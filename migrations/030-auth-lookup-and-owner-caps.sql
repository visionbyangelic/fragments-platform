-- 030: indexed email lookup and owner row caps
-- (31 Dec 2026).
--
-- Two unrelated fixes in one run:
--
-- 1. Recovery-email and password-reset used to scan up to
--    4,000 auth users through the admin API to find one
--    address. That is slow, expensive, and recovery answered
--    differently when the address belonged to another wall.
--    This adds a server-only index from a hash of the email
--    to the auth user, kept in step by a trigger on
--    auth.users, so both routes do one indexed lookup. The
--    raw email is never stored in the index.
--
-- 2. A fake owner could create unlimited polls, quizzes,
--    capsules, collections and letters, and poll or quiz
--    options had no per-option size cap. Row caps and option
--    size checks now live in the database. Caps are far
--    above real use; they exist to stop storage flooding on
--    the free tier, not to limit real walls.
--
-- Safe to run more than once. Run before deploying the app
-- code that calls lookup_auth_user_by_email_hash; the routes
-- fall back to the old scan until this lands, so order is
-- not fragile.

begin;

-- Preflight: fragments live in public.entries. There is no
-- public.fragments table in this schema, and no profile
-- links table either: Find me elsewhere links live in the
-- profiles.social_links jsonb column (migration 008), size
-- capped in migration 023, so no cap trigger is needed here.
do $$
declare
  missing text;
begin
  select string_agg(name, ', ') into missing
  from unnest(array[
    'public.profiles',
    'public.entries', 'public.polls', 'public.quizzes',
    'public.quiz_questions', 'public.capsules',
    'public.collections', 'public.collection_items',
    'public.letters', 'public.fragment_replies'
  ]) as name
  where to_regclass(name) is null;
  if missing is not null then
    raise exception 'migration 030 missing tables: %', missing;
  end if;
end $$;

-- Column preflight for every column used below, so a rerun
-- fails with one clear list instead of stopping halfway.
do $$
declare
  missing text;
begin
  select string_agg(want.tbl || '.' || want.col, ', ') into missing
  from (values
    ('profiles', 'id'), ('profiles', 'social_links'),
    ('entries', 'id'), ('entries', 'profile_id'),
    ('polls', 'profile_id'), ('polls', 'options'),
    ('quizzes', 'id'), ('quizzes', 'profile_id'),
    ('quiz_questions', 'quiz_id'), ('quiz_questions', 'options'),
    ('capsules', 'profile_id'),
    ('collections', 'id'), ('collections', 'profile_id'),
    ('collection_items', 'collection_id'),
    ('letters', 'profile_id'),
    ('fragment_replies', 'entry_id')
  ) as want(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = want.tbl
      and c.column_name = want.col
  );
  if missing is not null then
    raise exception 'migration 030 missing columns: %', missing;
  end if;

  select string_agg(want.col, ', ') into missing
  from (values ('id'), ('email'), ('email_confirmed_at')) as want(col)
  where not exists (
    select 1 from pg_attribute a
    join pg_class t on t.oid = a.attrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'auth' and t.relname = 'users'
      and a.attname = want.col and not a.attisdropped
  );
  if missing is not null then
    raise exception 'migration 030 missing auth.users columns: %', missing;
  end if;
end $$;

create table if not exists public.auth_email_index (
  email_hash text primary key,
  auth_user_id uuid not null unique,
  email_confirmed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.auth_email_index enable row level security;
revoke all on public.auth_email_index from public, anon, authenticated;

-- Backfill from the auth records themselves.
insert into public.auth_email_index (email_hash, auth_user_id, email_confirmed)
select encode(sha256(convert_to(lower(u.email), 'UTF8')), 'hex'),
       u.id,
       u.email_confirmed_at is not null
from auth.users u
where u.email is not null and btrim(u.email) <> ''
on conflict (email_hash) do update
  set auth_user_id = excluded.auth_user_id,
      email_confirmed = excluded.email_confirmed,
      updated_at = now();

-- Keep the index in step as accounts are created, change
-- email, confirm, or are deleted.
create or replace function public.sync_auth_email_index()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.auth_email_index where auth_user_id = old.id;
    return old;
  end if;
  delete from public.auth_email_index where auth_user_id = new.id;
  if new.email is not null and btrim(new.email) <> '' then
    insert into public.auth_email_index (email_hash, auth_user_id, email_confirmed)
    values (
      encode(sha256(convert_to(lower(new.email), 'UTF8')), 'hex'),
      new.id,
      new.email_confirmed_at is not null
    )
    on conflict (email_hash) do update
      set auth_user_id = excluded.auth_user_id,
          email_confirmed = excluded.email_confirmed,
          updated_at = now();
  end if;
  return new;
end; $$;
revoke all on function public.sync_auth_email_index()
  from public, anon, authenticated;

drop trigger if exists sync_auth_email_index on auth.users;
create trigger sync_auth_email_index
  after insert or update of email, email_confirmed_at or delete
  on auth.users
  for each row execute function public.sync_auth_email_index();

-- One indexed lookup for the server routes. Service role
-- only: the answer names an account, so browsers never call
-- this.
create or replace function public.lookup_auth_user_by_email_hash(p_email_hash text)
returns table (auth_user_id uuid, email_confirmed boolean)
language sql stable security definer set search_path = public as $$
  select auth_user_id, email_confirmed
  from public.auth_email_index
  where email_hash = p_email_hash;
$$;
revoke all on function public.lookup_auth_user_by_email_hash(text)
  from public, anon, authenticated;
grant execute on function public.lookup_auth_user_by_email_hash(text)
  to service_role;

-- ---------------------------------------------------------------
-- Owner row caps.
-- ---------------------------------------------------------------

-- Option lists: every option a short string, whole list
-- small. Immutable so it can sit in a check constraint.
create or replace function public.options_list_ok(
  p_options jsonb, p_max_option integer, p_max_total integer
) returns boolean language sql immutable as $$
  select jsonb_typeof(p_options) = 'array'
     and jsonb_array_length(p_options) between 2 and 4
     and octet_length(p_options::text) <= p_max_total
     and not exists (
       select 1 from jsonb_array_elements(p_options) as opt
       where jsonb_typeof(opt) <> 'string'
          or char_length(opt #>> '{}') > p_max_option
     );
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'polls_options_size') then
    alter table public.polls add constraint polls_options_size
      check (public.options_list_ok(options, 60, 1024)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'quiz_questions_options_size') then
    alter table public.quiz_questions add constraint quiz_questions_options_size
      check (public.options_list_ok(options, 120, 2048)) not valid;
  end if;
end $$;

-- Count caps per wall. The trigger works out the wall per
-- table, then refuses the row that crosses the cap. Owner
-- and admin writes are capped too: the point is storage,
-- not trust. Service role and SQL editor are exempt so
-- repairs and seeds still work.
create or replace function public.guard_owner_row_cap()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cap integer := tg_argv[0]::integer;
  wall_id uuid;
  existing integer;
begin
  if auth.role() is null or auth.role() = 'service_role' then
    return new;
  end if;

  if tg_table_name in ('polls', 'quizzes', 'capsules', 'collections', 'letters') then
    wall_id := new.profile_id;
    execute format(
      'select count(*) from public.%I where profile_id = $1', tg_table_name)
      into existing using wall_id;
  elsif tg_table_name = 'quiz_questions' then
    select profile_id into wall_id from public.quizzes where id = new.quiz_id;
    select count(*) into existing
      from public.quiz_questions where quiz_id = new.quiz_id;
  elsif tg_table_name = 'collection_items' then
    select profile_id into wall_id from public.collections where id = new.collection_id;
    select count(*) into existing
      from public.collection_items where collection_id = new.collection_id;
  elsif tg_table_name = 'fragment_replies' then
    -- Editing an existing reply is an upsert; it adds no row,
    -- so the cap never blocks it.
    if exists (select 1 from public.fragment_replies where entry_id = new.entry_id) then
      return new;
    end if;
    select profile_id into wall_id from public.entries where id = new.entry_id;
    select count(*) into existing
      from public.fragment_replies r
      join public.entries e on e.id = r.entry_id
     where e.profile_id = wall_id;
  end if;

  if existing >= cap then
    raise exception 'row_cap: this wall has reached its limit for this, delete an old one first'
      using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke all on function public.guard_owner_row_cap()
  from public, anon, authenticated;

drop trigger if exists cap_polls on public.polls;
create trigger cap_polls before insert on public.polls
  for each row execute function public.guard_owner_row_cap('50');
drop trigger if exists cap_quizzes on public.quizzes;
create trigger cap_quizzes before insert on public.quizzes
  for each row execute function public.guard_owner_row_cap('50');
drop trigger if exists cap_quiz_questions on public.quiz_questions;
create trigger cap_quiz_questions before insert on public.quiz_questions
  for each row execute function public.guard_owner_row_cap('100');
drop trigger if exists cap_capsules on public.capsules;
create trigger cap_capsules before insert on public.capsules
  for each row execute function public.guard_owner_row_cap('50');
drop trigger if exists cap_collections on public.collections;
create trigger cap_collections before insert on public.collections
  for each row execute function public.guard_owner_row_cap('100');
drop trigger if exists cap_collection_items on public.collection_items;
create trigger cap_collection_items before insert on public.collection_items
  for each row execute function public.guard_owner_row_cap('1000');
drop trigger if exists cap_letters on public.letters;
create trigger cap_letters before insert on public.letters
  for each row execute function public.guard_owner_row_cap('200');
drop trigger if exists cap_fragment_replies on public.fragment_replies;
create trigger cap_fragment_replies before insert on public.fragment_replies
  for each row execute function public.guard_owner_row_cap('5000');

commit;
