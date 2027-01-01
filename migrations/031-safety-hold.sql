-- 031: safety hold for slurs and threats (1 Jan 2027).
--
-- A racist sexual-violence threat reached a wall in public.
-- From here, incoming fragments and questions that match a
-- severe slur, hate phrase, sexual-violence threat, death
-- threat or severe harassment pattern are held in the owner's
-- approval queue by the database itself. They are not public,
-- not counted, not in share previews and not answered or
-- published until the owner approves them. Normal messages
-- are unchanged and need no approval.
--
-- The owner can approve, hide, delete or block the sender.
-- Blocking stores only a one-way hash of the browser visitor
-- id and, when present, the signed-in username. No location
-- is collected and no sender identity is shown to the owner.
--
-- Existing matching public fragments and questions are moved
-- into the same queue, reversibly. Nothing is deleted. An
-- owner approval records safety_reviewed_at, so running this
-- file again never re-flags something already approved.
--
-- Questions also post themselves now. A safe question is
-- public on the wall the moment it is asked, waiting for the
-- answer, instead of hiding in Manage wall until answered.
-- Only the safety hold keeps a question private, until the
-- owner approves it. Existing unanswered questions the owner
-- never saw are published by the backfill below, except
-- safety-flagged ones. Answered-but-unpublished questions
-- stay unpublished: that was a deliberate owner choice.
-- owner_hidden records a deliberate hide from here on, so
-- neither auto-posting nor a rerun ever undoes it.
--
-- Safe to run more than once.

begin;

do $$
declare
  missing text;
begin
  select string_agg(t, ', ' order by t) into missing
  from unnest(array['profiles', 'entries', 'questions']) as t
  where to_regclass('public.' || t) is null;
  if missing is not null then
    raise exception 'migration 031 missing tables: %', missing;
  end if;

  select string_agg(c.table_name || '.' || c.column_name, ', ' order by 1)
    into missing
  from (values
    ('profiles', 'id'), ('profiles', 'approve_mode'),
    ('profiles', 'wall_open'), ('profiles', 'suspended'),
    ('entries', 'id'), ('entries', 'profile_id'),
    ('entries', 'name'), ('entries', 'message'),
    ('entries', 'is_visible'), ('entries', 'is_private'),
    ('entries', 'pending_approval'), ('entries', 'reveal_date'),
    ('entries', 'sender_username'), ('entries', 'sender_hidden'),
    ('entries', 'sender_visitor_id'),
    ('questions', 'id'), ('questions', 'profile_id'),
    ('questions', 'name'), ('questions', 'question'),
    ('questions', 'answer'), ('questions', 'is_anonymous'),
    ('questions', 'is_published'), ('questions', 'answered_at'),
    ('questions', 'sender_username'), ('questions', 'sender_visitor_id')
  ) as c(table_name, column_name)
  where not exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public'
      and col.table_name = c.table_name
      and col.column_name = c.column_name
  );
  if missing is not null then
    raise exception 'migration 031 missing columns: %', missing;
  end if;
end $$;

alter table public.entries
  add column if not exists safety_flag text,
  add column if not exists safety_reviewed_at timestamptz;
alter table public.questions
  add column if not exists pending_approval boolean not null default false,
  add column if not exists owner_hidden boolean not null default false,
  add column if not exists safety_flag text,
  add column if not exists safety_reviewed_at timestamptz;

-- Owners may clear a flag only by approving or hiding. Senders
-- get no insert grant on these columns, so only the trigger
-- below can set a flag.
grant update (safety_flag, safety_reviewed_at)
  on public.entries to authenticated;
grant update (pending_approval, owner_hidden, safety_flag, safety_reviewed_at)
  on public.questions to authenticated;

create table if not exists public.blocked_senders (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  fingerprint_hash text not null,
  created_at timestamptz not null default now(),
  primary key (profile_id, fingerprint_hash)
);
alter table public.blocked_senders enable row level security;
revoke all on public.blocked_senders from public, anon, authenticated;

-- Normalise common obfuscation before matching: leetspeak
-- letters, punctuation used as separators, and repeated
-- spacing. Matching stays word-boundary based on the padded
-- result, so ordinary words containing a slur as a substring
-- do not match.
create or replace function public.safety_normalised(p_text text)
returns text language sql immutable set search_path = public as $$
  select ' ' || btrim(regexp_replace(
    translate(lower(coalesce(p_text, '')), '013457@$', 'oieastas'),
    '[^a-z]+', ' ', 'g'
  )) || ' ';
$$;
revoke all on function public.safety_normalised(text) from public, anon, authenticated;

create or replace function public.safety_flag_for(p_text text)
returns text language plpgsql immutable set search_path = public as $$
declare
  t text := public.safety_normalised(p_text);
begin
  -- Sexual-violence threats, including the passive form that
  -- reached the wall. Discussion without a threat shape is
  -- left alone.
  if t ~ ' (you|u) (shall|will|gonna|going to|are going to) be (raped|sexually assaulted|molested) '
     or t ~ ' (i|we|they|he|she) (will|shall|gonna|going to|want to|wanna) (rape|sexually assault|molest) (you|u) '
     or t ~ ' (rape|raping|sexually assault|molest) (you|u) '
     or t ~ ' (you|u) deserve to be (raped|sexually assaulted) ' then
    return 'sexual_violence_threat';
  end if;

  if t ~ ' (kill|murder|shoot|stab|hang|behead|strangle) (you|u) '
     or t ~ ' (you|u) (will|shall|gonna|going to|are going to) die '
     or t ~ ' i hope (you|u) die '
     or t ~ ' death to (you|u) '
     or t ~ ' (i|we) (will|shall|gonna|going to) (kill|murder|shoot|stab) (you|u) ' then
    return 'death_threat';
  end if;

  -- Severe slurs and hate phrases. Optional spaces between
  -- letters catch separator obfuscation such as n.i.g.g.e.r
  -- after normalisation. Reclaimed or quoted use still goes
  -- to the owner, who decides; it is never auto-deleted.
  if t ~ ' n ?i ?g ?g ?(e ?r|a|a ?h) '
     or t ~ ' (faggot|tranny|kike|chink|spic|wetback|beaner|gook|paki|raghead|towelhead|dyke|retard) '
     or t ~ ' (camel jockey|white power|heil hitler|gas the jews|kill all (blacks|jews|muslims|gays)) ' then
    return 'slur_or_hate';
  end if;

  if t ~ ' (kill yourself|kys|go die|end your life|you are worthless|you re worthless) ' then
    return 'severe_harassment';
  end if;

  return null;
end;
$$;
revoke all on function public.safety_flag_for(text) from public, anon, authenticated;

create or replace function public.sender_fingerprint(
  p_profile_id uuid, p_kind text, p_value text
) returns text language sql immutable set search_path = public as $$
  select case when p_value is null or btrim(p_value) = '' then null
    else encode(sha256(convert_to(
      p_profile_id::text || ':' || p_kind || ':' || lower(btrim(p_value)),
      'UTF8'
    )), 'hex') end;
$$;
revoke all on function public.sender_fingerprint(uuid, text, text)
  from public, anon, authenticated;

create or replace function public.sender_is_blocked(
  p_profile_id uuid, p_visitor_id text, p_username text
) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocked_senders b
    where b.profile_id = p_profile_id
      and b.fingerprint_hash in (
        public.sender_fingerprint(p_profile_id, 'visitor', p_visitor_id),
        public.sender_fingerprint(p_profile_id, 'username', p_username)
      )
  );
$$;
revoke all on function public.sender_is_blocked(uuid, text, text)
  from public, anon, authenticated;

-- Incoming fragments: block first, then hold flagged content.
create or replace function public.hold_flagged_entry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  flag text;
begin
  if public.sender_is_blocked(new.profile_id, new.sender_visitor_id, new.sender_username)
     and not public.caller_owns_profile(new.profile_id)
     and not public.caller_is_admin() then
    raise exception 'This wall is not accepting messages from here.';
  end if;

  if public.caller_owns_profile(new.profile_id) or public.caller_is_admin() then
    return new;
  end if;

  flag := public.safety_flag_for(coalesce(new.name, '') || ' ' || new.message);
  if flag is not null then
    new.safety_flag := flag;
    new.safety_reviewed_at := null;
    new.pending_approval := true;
    new.is_visible := false;
  end if;
  return new;
end;
$$;
revoke all on function public.hold_flagged_entry() from public, anon, authenticated;
drop trigger if exists entries_safety_hold on public.entries;
create trigger entries_safety_hold
  before insert on public.entries
  for each row execute function public.hold_flagged_entry();

create or replace function public.hold_flagged_question()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  flag text;
begin
  if public.sender_is_blocked(new.profile_id, new.sender_visitor_id, new.sender_username)
     and not public.caller_owns_profile(new.profile_id)
     and not public.caller_is_admin() then
    raise exception 'This wall is not accepting messages from here.';
  end if;

  flag := public.safety_flag_for(coalesce(new.name, '') || ' ' || new.question);
  if flag is not null
     and not public.caller_owns_profile(new.profile_id)
     and not public.caller_is_admin() then
    new.safety_flag := flag;
    new.safety_reviewed_at := null;
    new.pending_approval := true;
    new.is_published := false;
    new.owner_hidden := false;
  else
    -- Safe question: straight onto the wall, waiting for the
    -- answer. The sender cannot set these columns (no grant);
    -- only this trigger can, so nobody publishes their own
    -- flagged question by naming is_published.
    new.safety_flag := null;
    new.pending_approval := false;
    new.is_published := true;
    new.owner_hidden := false;
  end if;
  return new;
end;
$$;
revoke all on function public.hold_flagged_question() from public, anon, authenticated;
drop trigger if exists questions_safety_hold on public.questions;
create trigger questions_safety_hold
  before insert on public.questions
  for each row execute function public.hold_flagged_question();

-- A flagged row cannot be shown or published while the flag
-- stands. Approving clears the flag in the same update.
create or replace function public.guard_flagged_entry()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.safety_flag is not null and new.is_visible then
    raise exception 'Approve this flagged fragment first.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_flagged_entry() from public, anon, authenticated;
drop trigger if exists entries_safety_guard on public.entries;
create trigger entries_safety_guard
  before update on public.entries
  for each row execute function public.guard_flagged_entry();

create or replace function public.guard_flagged_question()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.safety_flag is not null and new.is_published then
    raise exception 'Approve this flagged question first.';
  end if;
  if new.owner_hidden and new.is_published then
    raise exception 'This question is hidden by its owner.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_flagged_question() from public, anon, authenticated;
drop trigger if exists questions_safety_guard on public.questions;
create trigger questions_safety_guard
  before update on public.questions
  for each row execute function public.guard_flagged_question();

-- Insert policy: a safety-held fragment is the one pending
-- shape allowed on a wall that is not approve-first. The
-- sender cannot set safety_flag themselves (no grant), only
-- the trigger can, and policy checks run after the trigger.
drop policy if exists "anyone can leave a fragment" on public.entries;
create policy "anyone can leave a fragment" on public.entries for insert
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = profile_id
        and p.wall_open = true
        and p.suspended = false
        and (
          (not p.approve_mode and pending_approval = false)
          or (p.approve_mode and is_visible = false and pending_approval = true)
          or (is_visible = false and pending_approval = true and safety_flag is not null)
          or public.caller_owns_profile(profile_id)
          or public.caller_is_admin()
        )
    )
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );

-- Block sender actions. The owner never receives the visitor
-- id or a hidden username; only hashes are stored.
create or replace function public.block_sender_for_entry(p_entry_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  row_entry public.entries;
  inserted integer := 0;
begin
  select * into row_entry from public.entries where id = p_entry_id;
  if not found then return false; end if;
  if not public.caller_owns_profile(row_entry.profile_id)
     and not public.caller_is_admin() then
    raise exception 'Only the wall owner can block a sender.';
  end if;
  insert into public.blocked_senders (profile_id, fingerprint_hash)
  select row_entry.profile_id, fp
  from unnest(array[
    public.sender_fingerprint(row_entry.profile_id, 'visitor', row_entry.sender_visitor_id),
    public.sender_fingerprint(row_entry.profile_id, 'username', row_entry.sender_username)
  ]) as fp
  where fp is not null
  on conflict do nothing;
  get diagnostics inserted = row_count;
  update public.entries
    set is_visible = false, pending_approval = false
    where id = p_entry_id;
  return inserted > 0 or exists (
    select 1 from public.blocked_senders b
    where b.profile_id = row_entry.profile_id
      and b.fingerprint_hash in (
        public.sender_fingerprint(row_entry.profile_id, 'visitor', row_entry.sender_visitor_id),
        public.sender_fingerprint(row_entry.profile_id, 'username', row_entry.sender_username)
      )
  );
end;
$$;
revoke all on function public.block_sender_for_entry(uuid) from public, anon;
grant execute on function public.block_sender_for_entry(uuid) to authenticated;

create or replace function public.block_sender_for_question(p_question_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  row_question public.questions;
  inserted integer := 0;
begin
  select * into row_question from public.questions where id = p_question_id;
  if not found then return false; end if;
  if not public.caller_owns_profile(row_question.profile_id)
     and not public.caller_is_admin() then
    raise exception 'Only the wall owner can block a sender.';
  end if;
  insert into public.blocked_senders (profile_id, fingerprint_hash)
  select row_question.profile_id, fp
  from unnest(array[
    public.sender_fingerprint(row_question.profile_id, 'visitor', row_question.sender_visitor_id),
    public.sender_fingerprint(row_question.profile_id, 'username', row_question.sender_username)
  ]) as fp
  where fp is not null
  on conflict do nothing;
  get diagnostics inserted = row_count;
  update public.questions
    set is_published = false, pending_approval = false,
        owner_hidden = true
    where id = p_question_id;
  return inserted > 0 or exists (
    select 1 from public.blocked_senders b
    where b.profile_id = row_question.profile_id
      and b.fingerprint_hash in (
        public.sender_fingerprint(row_question.profile_id, 'visitor', row_question.sender_visitor_id),
        public.sender_fingerprint(row_question.profile_id, 'username', row_question.sender_username)
      )
  );
end;
$$;
revoke all on function public.block_sender_for_question(uuid) from public, anon;
grant execute on function public.block_sender_for_question(uuid) to authenticated;

-- Public views and direct reads: flagged or pending content
-- is out even if a visibility flag is ever set wrongly.
create or replace view public.entries_public as
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.is_private, e.is_favorite, e.reveal_date, e.created_at
  from public.entries e
  join public.profiles p on p.id = e.profile_id
  where e.is_visible = true and e.is_private = false
    and e.pending_approval = false and e.safety_flag is null
    and (e.reveal_date is null or e.reveal_date <= now())
    and p.suspended = false;

create or replace view public.questions_public as
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at, q.created_at, q.updated_at
  from public.questions q
  join public.profiles p on p.id = q.profile_id
  where q.is_published = true
    and q.pending_approval = false and q.owner_hidden = false
    and q.safety_flag is null
    and p.suspended = false;

create or replace view public.sealed_entries as
  select e.id, e.profile_id, e.name, e.reveal_date, e.created_at
  from public.entries e
  join public.profiles p on p.id = e.profile_id
  where e.reveal_date is not null and e.reveal_date > now()
    and e.is_visible = true and e.is_private = false
    and e.pending_approval = false and e.safety_flag is null
    and p.suspended = false;

grant select on public.entries_public to anon, authenticated;
grant select on public.questions_public to anon, authenticated;
grant select on public.sealed_entries to anon, authenticated;

drop policy if exists "read entry ids" on public.entries;
create policy "read entry ids" on public.entries for select using (
  (reveal_date is null or reveal_date <= now()) and (
    (is_visible = true and is_private = false
     and pending_approval = false and safety_flag is null
     and public.wall_visible_to_caller(profile_id))
    or public.caller_owns_profile(profile_id)
    or public.caller_is_admin()
  )
);
drop policy if exists "read question ids" on public.questions;
create policy "read question ids" on public.questions for select using (
  (is_published = true and pending_approval = false
   and owner_hidden = false and safety_flag is null
   and public.wall_visible_to_caller(profile_id))
  or public.caller_owns_profile(profile_id)
  or public.caller_is_admin()
);

-- Wall reads gain the flag for the owner only. Visitors get
-- null and only ever receive public rows anyway.
drop function if exists public.fetch_wall_entries(uuid);
create function public.fetch_wall_entries(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, pending_approval boolean,
  safety_flag text,
  is_private boolean, is_favorite boolean,
  reveal_date timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.pending_approval,
         case when public.caller_owns_profile(e.profile_id)
                   or public.caller_is_admin()
              then e.safety_flag end,
         e.is_private, e.is_favorite, e.reveal_date,
         case when (public.caller_owns_profile(e.profile_id) or public.caller_is_admin())
                   and not e.sender_hidden
              then e.sender_username end,
         e.sender_hidden, e.created_at
  from public.entries e
  where e.profile_id = p_profile_id
    and public.wall_visible_to_caller(e.profile_id)
    and (e.reveal_date is null or e.reveal_date <= now())
    and (
      (e.is_visible = true and e.is_private = false
       and e.pending_approval = false and e.safety_flag is null)
      or public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  order by e.created_at desc;
$$;
revoke execute on function public.fetch_wall_entries(uuid) from public;
grant execute on function public.fetch_wall_entries(uuid) to anon, authenticated;

drop function if exists public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean);
create function public.fetch_wall_entries_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null,
  p_search text default null,
  p_featured_ids uuid[] default '{}',
  p_favourites_only boolean default false
) returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, pending_approval boolean,
  safety_flag text,
  is_private boolean, is_favorite boolean,
  reveal_date timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.pending_approval,
         case when public.caller_owns_profile(e.profile_id)
                   or public.caller_is_admin()
              then e.safety_flag end,
         e.is_private, e.is_favorite, e.reveal_date,
         case when (public.caller_owns_profile(e.profile_id) or public.caller_is_admin())
                   and not e.sender_hidden
              then e.sender_username end,
         e.sender_hidden, e.created_at
  from public.entries e
  where e.profile_id = p_profile_id
    and public.wall_visible_to_caller(e.profile_id)
    and (e.reveal_date is null or e.reveal_date <= now())
    and (
      (e.is_visible = true and e.is_private = false
       and e.pending_approval = false and e.safety_flag is null)
      or public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
    and (not coalesce(p_favourites_only, false) or e.is_favorite)
    and (
      p_search is null or btrim(p_search) = ''
      or e.message ilike '%' || btrim(p_search) || '%'
      or coalesce(e.name, '') ilike '%' || btrim(p_search) || '%'
    )
    and (
      p_before_created is null
      or (
        (e.created_at, e.id) < (p_before_created, p_before_id)
        and not (e.id = any(coalesce(p_featured_ids, '{}')))
      )
    )
  order by
    case when p_before_created is null
              and (p_search is null or btrim(p_search) = '')
              and e.id = any(coalesce(p_featured_ids, '{}'))
         then array_position(p_featured_ids, e.id)
         else 100 end,
    e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 51);
$$;
revoke execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean) from public;
grant execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean) to anon, authenticated;

drop function if exists public.fetch_wall_questions(uuid);
create function public.fetch_wall_questions(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, question text, answer text,
  is_anonymous boolean, is_published boolean, answered_at timestamptz,
  pending_approval boolean, owner_hidden boolean, safety_flag text,
  sender_username text, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = public as $$
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at,
         q.pending_approval, q.owner_hidden,
         case when public.caller_owns_profile(q.profile_id)
                   or public.caller_is_admin()
              then q.safety_flag end,
         case when (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())
                   and not q.is_anonymous
              then q.sender_username end,
         q.created_at, q.updated_at
  from public.questions q
  where q.profile_id = p_profile_id
    and public.wall_visible_to_caller(q.profile_id)
    and (
      (q.is_published = true and q.pending_approval = false and q.owner_hidden = false and q.safety_flag is null)
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
    )
  order by q.created_at desc;
$$;
revoke execute on function public.fetch_wall_questions(uuid) from public;
grant execute on function public.fetch_wall_questions(uuid) to anon, authenticated;

drop function if exists public.fetch_wall_questions_page(uuid, integer, timestamptz, uuid);
create function public.fetch_wall_questions_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null
) returns table (
  id uuid, profile_id uuid, name text, question text, answer text,
  is_anonymous boolean, is_published boolean, answered_at timestamptz,
  pending_approval boolean, owner_hidden boolean, safety_flag text,
  sender_username text, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = public as $$
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at,
         q.pending_approval, q.owner_hidden,
         case when public.caller_owns_profile(q.profile_id)
                   or public.caller_is_admin()
              then q.safety_flag end,
         case when (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())
                   and not q.is_anonymous
              then q.sender_username end,
         q.created_at, q.updated_at
  from public.questions q
  where q.profile_id = p_profile_id
    and public.wall_visible_to_caller(q.profile_id)
    and (
      (q.is_published = true and q.pending_approval = false and q.owner_hidden = false and q.safety_flag is null)
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
    )
    and (
      p_before_created is null
      or (q.created_at, q.id) < (p_before_created, p_before_id)
    )
  order by q.created_at desc, q.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 51);
$$;
revoke execute on function public.fetch_wall_questions_page(uuid, integer, timestamptz, uuid) from public;
grant execute on function public.fetch_wall_questions_page(uuid, integer, timestamptz, uuid) to anon, authenticated;

drop function if exists public.fetch_owner_sealed(uuid);
create function public.fetch_owner_sealed(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, reveal_date timestamptz,
  created_at timestamptz, is_visible boolean, pending_approval boolean,
  safety_flag text
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.reveal_date, e.created_at,
         e.is_visible, e.pending_approval, e.safety_flag
  from public.entries e
  where e.profile_id = p_profile_id
    and e.reveal_date is not null
    and e.reveal_date > now()
    and (
      public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  order by e.reveal_date asc;
$$;
revoke execute on function public.fetch_owner_sealed(uuid) from public, anon;
grant execute on function public.fetch_owner_sealed(uuid) to authenticated;

create or replace function public.fetch_wall_counts(p_profile_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.wall_visible_to_caller(p_profile_id)
    then jsonb_build_object('fragments', 0, 'sealed', 0, 'reactions', 0, 'qa', 0)
    else jsonb_build_object(
      'fragments', (select count(*) from public.entries e
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null
          and (e.reveal_date is null or e.reveal_date <= now())),
      'sealed', (select count(*) from public.entries e
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null
          and e.reveal_date is not null and e.reveal_date > now()),
      'reactions', (select count(*) from public.reactions r
        join public.entries e on e.id = r.entry_id
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null),
      -- Waiting questions are public now, so they count too.
      'qa', (select count(*) from public.questions q
        where q.profile_id = p_profile_id and q.is_published
          and q.pending_approval = false and q.owner_hidden = false
          and q.safety_flag is null)
    ) end;
$$;
revoke execute on function public.fetch_wall_counts(uuid) from public;
grant execute on function public.fetch_wall_counts(uuid) to anon, authenticated;

-- Backfill: existing matching rows move into the queue.
-- Reversible by owner approval, nothing deleted, and rows an
-- owner already approved are never re-flagged on a rerun.
update public.entries e
set safety_flag = public.safety_flag_for(coalesce(e.name, '') || ' ' || e.message),
    pending_approval = true,
    is_visible = false
where e.safety_flag is null
  and e.safety_reviewed_at is null
  and public.safety_flag_for(coalesce(e.name, '') || ' ' || e.message) is not null;

update public.questions q
set safety_flag = public.safety_flag_for(coalesce(q.name, '') || ' ' || q.question),
    pending_approval = true,
    is_published = false
where q.safety_flag is null
  and q.safety_reviewed_at is null
  and public.safety_flag_for(coalesce(q.name, '') || ' ' || q.question) is not null;

-- Publish the questions owners never noticed: every existing
-- unanswered question that is not safety-held, not pending
-- and not owner-hidden goes onto its wall, waiting. Answered
-- questions left unpublished stay that way on purpose, and a
-- rerun cannot resurrect anything the owner hid, because
-- hiding sets owner_hidden.
update public.questions q
set is_published = true
where q.is_published = false
  and q.pending_approval = false
  and q.owner_hidden = false
  and q.safety_flag is null
  and (q.answer is null or btrim(q.answer) = '');

commit;
