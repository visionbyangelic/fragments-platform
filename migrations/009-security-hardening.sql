-- 009: security hardening (29 Dec 2026).
--
-- What this fixes, in plain terms:
-- 1. Nobody can make themself platform admin or unsuspend themself.
-- 2. Anonymous sender recording stays exactly as designed: the
--    sender's username and browser id are still stored for our own
--    tracking. What changes is who can read them back. Browsers
--    only ever receive safe columns through the public views and
--    the fetch functions below; sender columns never leave the
--    database except to the wall's owner (and only when the sender
--    did not hide) or through the service role.
-- 3. Reactions can only be taken back by the browser that left
--    them, through a function; the table itself is closed.
-- 4. A capsule's reveal date cannot move earlier, and a sealed
--    fragment's reveal date cannot be edited by its owner at all
--    (no update grant on that column).
-- 5. Quiz answers stay in the database. Players get questions
--    without correct_index, send their picks to a function, and
--    the function scores and saves the attempt. Nobody can read
--    answers early or save a score they did not earn.
-- 6. login_attempts and notification_log get row level security
--    and lose every grant: server-only, as always intended.
-- 7. The quiz and wallpaper schema that only existed live is
--    written down here, so a fresh install works.
--
-- Run once in the Supabase SQL editor, after 001-008, together
-- with deploying the matching app code. The app code that reads
-- through the new views/functions must not go live before this
-- migration, and this migration should not sit long without the
-- app code: old code selecting every column will be refused the
-- sender columns once this runs.

begin;

-- ---------------------------------------------------------------
-- Missing schema, backfilled from the app code that uses it.
-- ---------------------------------------------------------------
alter table public.profiles add column if not exists wallpaper_url text;
alter table public.profiles add column if not exists wallpaper_text_color text;

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  leaderboard_public boolean not null default false,
  closed boolean not null default false,
  killer_question_id uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question text not null,
  kind text not null default 'mc' check (kind in ('mc', 'tf')),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  correct_index integer not null check (correct_index >= 0),
  "position" integer not null default 0
);
alter table public.quizzes
  add column if not exists killer_question_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'quizzes_killer_question_fk'
  ) then
    alter table public.quizzes
      add constraint quizzes_killer_question_fk
      foreign key (killer_question_id) references public.quiz_questions(id) on delete set null;
  end if;
end $$;
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  visitor_id text not null,
  player_name text not null default 'Anonymous',
  score integer not null check (score >= 0),
  total integer not null check (total > 0),
  answers jsonb,
  created_at timestamptz not null default now()
);
create index if not exists quizzes_profile_idx on public.quizzes(profile_id, created_at desc);
create index if not exists quiz_questions_quiz_idx on public.quiz_questions(quiz_id, "position");
create index if not exists quiz_attempts_quiz_idx on public.quiz_attempts(quiz_id, created_at desc);

-- Wallpaper storage: public bucket, one folder per owner, named
-- by auth user id (see src/lib/wallpaper.ts).
insert into storage.buckets (id, name, public)
values ('wallpapers', 'wallpapers', true)
on conflict (id) do update set public = true;
drop policy if exists "wallpapers are public" on storage.objects;
create policy "wallpapers are public" on storage.objects for select
  using (bucket_id = 'wallpapers');
drop policy if exists "owners upload wallpapers" on storage.objects;
create policy "owners upload wallpapers" on storage.objects for insert to authenticated
  with check (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "owners delete wallpapers" on storage.objects;
create policy "owners delete wallpapers" on storage.objects for delete to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------
-- Helpers. Security definer so policies and functions can ask
-- "is the caller the owner/admin" without recursion.
-- ---------------------------------------------------------------
create or replace function public.caller_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = auth.uid() and is_platform_admin
  );
$$;
create or replace function public.caller_owns_profile(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = p_profile_id and auth_user_id = auth.uid()
  );
$$;
-- Policies and triggers call these as the querying user, so
-- execute must be granted. Both only ever answer questions
-- about the caller themself.
revoke execute on function public.caller_is_admin() from public;
revoke execute on function public.caller_owns_profile(uuid) from public;
grant execute on function public.caller_is_admin() to anon, authenticated;
grant execute on function public.caller_owns_profile(uuid) to anon, authenticated;
-- The caller's own wall username, for insert policies that check
-- a sender name is really the sender's. Browsers cannot select
-- auth_user_id, so the policy cannot look this up itself.
create or replace function public.caller_username()
returns text language sql stable security definer set search_path = public as $$
  select username from public.profiles where auth_user_id = auth.uid();
$$;
revoke execute on function public.caller_username() from public;
grant execute on function public.caller_username() to anon, authenticated;

-- ---------------------------------------------------------------
-- 1. Profile privilege guard.
-- ---------------------------------------------------------------
create or replace function public.guard_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- SQL editor / service role / migrations: no end-user role.
  if auth.role() is null or auth.role() = 'service_role' then
    return new;
  end if;
  if public.caller_is_admin() then
    return new;
  end if;
  if new.is_platform_admin is distinct from old.is_platform_admin
     or new.suspended is distinct from old.suspended then
    raise exception 'admin and suspension can only be changed by the platform owner';
  end if;
  -- Linking your own account to an unclaimed profile is the one
  -- auth_user_id change a non-admin may make (claim_angelic_profile
  -- runs as the caller). Stealing or moving a claimed profile is not.
  if new.auth_user_id is distinct from old.auth_user_id
     and not (old.auth_user_id is null and new.auth_user_id = auth.uid()) then
    raise exception 'a claimed profile cannot be moved to another account';
  end if;
  if new.username is distinct from old.username
     or new.created_at is distinct from old.created_at then
    raise exception 'username and creation date cannot be changed';
  end if;
  return new;
end; $$;
drop trigger if exists guard_profile_privileges on public.profiles;
create trigger guard_profile_privileges before update on public.profiles
  for each row execute function public.guard_profile_privileges();

create or replace function public.guard_profile_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() in ('anon', 'authenticated') and not public.caller_is_admin() then
    new.is_platform_admin := false;
    new.suspended := false;
  end if;
  return new;
end; $$;
drop trigger if exists guard_profile_insert on public.profiles;
create trigger guard_profile_insert before insert on public.profiles
  for each row execute function public.guard_profile_insert();

-- ---------------------------------------------------------------
-- 4. Capsule reveal date never moves earlier.
-- ---------------------------------------------------------------
create or replace function public.guard_capsule_date()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() is null or auth.role() = 'service_role' then
    return new;
  end if;
  if new.reveal_date < old.reveal_date then
    raise exception 'a capsule cannot be opened earlier than promised';
  end if;
  return new;
end; $$;
drop trigger if exists guard_capsule_date on public.capsules;
create trigger guard_capsule_date before update on public.capsules
  for each row execute function public.guard_capsule_date();

-- ---------------------------------------------------------------
-- 6. Server-only tables.
-- ---------------------------------------------------------------
alter table public.login_attempts enable row level security;
alter table public.notification_log enable row level security;
revoke all on public.login_attempts from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;

-- ---------------------------------------------------------------
-- Row level security, rebuilt from scratch on every table this
-- migration touches, so no stray permissive policy from the live
-- project survives underneath the new rules.
-- ---------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.questions enable row level security;
alter table public.reactions enable row level security;
alter table public.capsules enable row level security;
alter table public.capsule_contributions enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;

do $$
declare pol record;
begin
  for pol in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','entries','questions','reactions',
                        'capsules','capsule_contributions','quizzes',
                        'quiz_questions','quiz_attempts')
  loop
    execute format('drop policy %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

-- Profiles: public rows, owner or admin writes. Column grants
-- below decide which fields a browser may even name.
create policy "profiles are public" on public.profiles for select using (true);
create policy "users create their profile" on public.profiles for insert to authenticated
  with check (auth_user_id = auth.uid());
create policy "owners update their profile" on public.profiles for update to authenticated
  using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());
create policy "platform admins update any profile" on public.profiles for update to authenticated
  using (public.caller_is_admin()) with check (true);

-- Entries/questions: direct reads are id-only (for update/delete
-- matching); real reads go through the views/functions. Inserts
-- keep the sender-recording rules: a sender name only ever passes
-- when it is the signed-in sender's own username.
create policy "read entry ids" on public.entries for select using (
  (reveal_date is null or reveal_date <= now()) and (
    (is_visible = true and is_private = false)
    or public.caller_owns_profile(profile_id)
    or public.caller_is_admin()
  )
);
create policy "anyone can leave a fragment" on public.entries for insert
  with check (
    exists (select 1 from public.profiles p where p.id = profile_id and p.wall_open = true and p.suspended = false)
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );
create policy "owners moderate entries" on public.entries for update to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin())
  with check (public.caller_owns_profile(profile_id) or public.caller_is_admin());
create policy "owners delete entries" on public.entries for delete to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin());

create policy "read question ids" on public.questions for select using (
  is_published = true
  or public.caller_owns_profile(profile_id)
  or public.caller_is_admin()
);
create policy "anyone can ask a question" on public.questions for insert
  with check (
    exists (select 1 from public.profiles p where p.id = profile_id and p.wall_open = true and p.suspended = false)
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );
create policy "owners manage questions" on public.questions for update to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin())
  with check (public.caller_owns_profile(profile_id) or public.caller_is_admin());
create policy "owners delete questions" on public.questions for delete to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin());

-- Reactions: no direct access at all. The functions below are
-- the only door, and they never hand out other browsers' ids.
-- (No policies on purpose: row level security denies by default.)

create policy "capsules are public" on public.capsules for select using (true);
create policy "owners manage capsules" on public.capsules for insert to authenticated
  with check (public.caller_owns_profile(profile_id));
create policy "owners update capsules" on public.capsules for update to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin())
  with check (public.caller_owns_profile(profile_id) or public.caller_is_admin());
create policy "owners delete capsules" on public.capsules for delete to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin());

-- Contributions: anyone may seal one, sender name only their own.
-- Reads only through capsule_contributions_public (rebuilt below
-- without sender columns, message null until reveal).
create policy "anyone can contribute" on public.capsule_contributions for insert
  with check (
    exists (select 1 from public.capsules c where c.id = capsule_id)
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );

-- Quizzes: the quiz row is public; questions are id-only direct
-- (owner write matching), real reads through the function that
-- withholds correct_index from players. Attempts: no direct
-- access; scored and read through functions.
create policy "quizzes are public" on public.quizzes for select using (true);
create policy "owners manage quizzes" on public.quizzes for insert to authenticated
  with check (public.caller_owns_profile(profile_id));
create policy "owners update quizzes" on public.quizzes for update to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin())
  with check (public.caller_owns_profile(profile_id) or public.caller_is_admin());
create policy "owners delete quizzes" on public.quizzes for delete to authenticated
  using (public.caller_owns_profile(profile_id) or public.caller_is_admin());

create policy "read quiz question ids" on public.quiz_questions for select using (
  exists (select 1 from public.quizzes q where q.id = quiz_id
          and (public.caller_owns_profile(q.profile_id) or public.caller_is_admin()))
);
create policy "owners add quiz questions" on public.quiz_questions for insert to authenticated
  with check (exists (select 1 from public.quizzes q where q.id = quiz_id
                      and public.caller_owns_profile(q.profile_id)));
create policy "owners update quiz questions" on public.quiz_questions for update to authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id
                 and (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())))
  with check (exists (select 1 from public.quizzes q where q.id = quiz_id
                      and (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())));
create policy "owners delete quiz questions" on public.quiz_questions for delete to authenticated
  using (exists (select 1 from public.quizzes q where q.id = quiz_id
                 and (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())));

-- ---------------------------------------------------------------
-- Public views: safe columns only, no sender anything.
-- ---------------------------------------------------------------
create or replace view public.entries_public as
  select id, profile_id, name, message, color, shape,
         is_visible, is_private, is_favorite, reveal_date, created_at
  from public.entries
  where is_visible = true and is_private = false
    and (reveal_date is null or reveal_date <= now());

create or replace view public.questions_public as
  select id, profile_id, name, question, answer,
         is_anonymous, is_published, answered_at, created_at, updated_at
  from public.questions
  where is_published = true;

create or replace view public.capsule_contributions_public as
  select cc.id, cc.capsule_id, cc.name, cc.created_at,
    case when c.reveal_date <= now() then cc.message else null end as message
  from public.capsule_contributions cc
  join public.capsules c on c.id = cc.capsule_id;

-- Sealed placeholders, unchanged shape, explicit columns.
create or replace view public.sealed_entries as
  select id, profile_id, name, reveal_date, created_at
  from public.entries
  where reveal_date is not null and reveal_date > now()
    and is_visible = true and is_private = false;

-- ---------------------------------------------------------------
-- Read functions. Sender identity is returned only to the wall's
-- owner or the platform admin, and only when the sender did not
-- choose anonymous. The stored record itself is untouched: our
-- tracking stays complete in the table, readable through the
-- service role, never through a visitor's browser.
-- ---------------------------------------------------------------
create or replace function public.fetch_wall_entries(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, is_private boolean,
  is_favorite boolean, reveal_date timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.is_private, e.is_favorite, e.reveal_date,
         case when (public.caller_owns_profile(e.profile_id) or public.caller_is_admin())
                   and not e.sender_hidden
              then e.sender_username end,
         e.sender_hidden, e.created_at
  from public.entries e
  where e.profile_id = p_profile_id
    and (e.reveal_date is null or e.reveal_date <= now())
    and (
      (e.is_visible = true and e.is_private = false)
      or public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  order by e.created_at desc;
$$;

create or replace function public.fetch_wall_questions(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, question text, answer text,
  is_anonymous boolean, is_published boolean, answered_at timestamptz,
  sender_username text, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = public as $$
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at,
         case when (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())
                   and not q.is_anonymous
              then q.sender_username end,
         q.created_at, q.updated_at
  from public.questions q
  where q.profile_id = p_profile_id
    and (
      q.is_published = true
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
    )
  order by q.created_at desc;
$$;

-- Own profile in full (auth id, notification switch, admin flag);
-- everyone else reads the safe public columns.
create or replace function public.my_profile()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where auth_user_id = auth.uid();
$$;
create or replace function public.all_profiles_admin()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where public.caller_is_admin()
  order by created_at asc;
$$;

-- ---------------------------------------------------------------
-- Reactions through functions only.
-- ---------------------------------------------------------------
create or replace function public.fetch_reactions(p_entry_ids uuid[], p_visitor_id text)
returns table (entry_id uuid, heart bigint, laugh bigint, warm bigint, mine text[])
language sql stable security definer set search_path = public as $$
  select r.entry_id,
         count(*) filter (where r.emoji = 'heart'),
         count(*) filter (where r.emoji = 'laugh'),
         count(*) filter (where r.emoji = 'warm'),
         coalesce(array_agg(r.emoji) filter (where r.visitor_id = p_visitor_id), '{}')
  from public.reactions r
  where r.entry_id = any(p_entry_ids)
  group by r.entry_id;
$$;

create or replace function public.toggle_reaction(p_entry_id uuid, p_emoji text, p_visitor_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare deleted integer;
begin
  if p_emoji not in ('heart', 'laugh', 'warm') then
    raise exception 'unknown reaction';
  end if;
  if p_visitor_id is null or char_length(p_visitor_id) > 64 then
    raise exception 'missing visitor id';
  end if;
  delete from public.reactions
   where entry_id = p_entry_id and visitor_id = p_visitor_id and emoji = p_emoji;
  get diagnostics deleted = row_count;
  if deleted > 0 then
    return false;
  end if;
  insert into public.reactions (entry_id, visitor_id, emoji)
  values (p_entry_id, p_visitor_id, p_emoji);
  return true;
end; $$;

-- ---------------------------------------------------------------
-- Quiz play: questions without answers, scoring in the database.
-- ---------------------------------------------------------------
create or replace function public.fetch_quiz_questions(p_quiz_id uuid)
returns table (
  id uuid, quiz_id uuid, question text, kind text,
  options jsonb, correct_index integer, "position" integer
) language sql stable security definer set search_path = public as $$
  select qq.id, qq.quiz_id, qq.question, qq.kind, qq.options,
         case when public.caller_owns_profile(q.profile_id) or public.caller_is_admin()
              then qq.correct_index end,
         qq."position"
  from public.quiz_questions qq
  join public.quizzes q on q.id = qq.quiz_id
  where qq.quiz_id = p_quiz_id
  order by qq."position" asc;
$$;

-- p_answers: one pick per question, in position order, null for
-- skipped. The score, total and right-question ids are worked
-- out here; the caller cannot supply them. Correct indexes come
-- back only after the attempt is saved, for the result review.
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid, p_visitor_id text, p_player_name text, p_answers jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  quiz_row public.quizzes;
  total_q integer;
  score_q integer;
  right_ids jsonb;
  correct_indexes jsonb;
  attempt_row public.quiz_attempts;
begin
  select * into quiz_row from public.quizzes where id = p_quiz_id;
  if not found then raise exception 'quiz not found'; end if;
  if quiz_row.closed then raise exception 'this quiz is closed'; end if;
  if p_visitor_id is null or char_length(p_visitor_id) > 64 then
    raise exception 'missing visitor id';
  end if;
  if jsonb_typeof(p_answers) <> 'array' then
    raise exception 'answers must be a list';
  end if;

  select count(*) into total_q from public.quiz_questions where quiz_id = p_quiz_id;
  if total_q = 0 or jsonb_array_length(p_answers) <> total_q then
    raise exception 'answer every question slot';
  end if;

  select
    count(*) filter (where pick = qq.correct_index),
    coalesce(jsonb_agg(qq.id order by qq."position") filter (where pick = qq.correct_index), '[]'::jsonb),
    jsonb_agg(qq.correct_index order by qq."position")
  into score_q, right_ids, correct_indexes
  from (
    select qq.*, (p_answers ->> ((row_number() over (order by qq."position"))::integer - 1))::integer as pick
    from public.quiz_questions qq
    where qq.quiz_id = p_quiz_id
  ) qq;

  insert into public.quiz_attempts (quiz_id, visitor_id, player_name, score, total, answers)
  values (
    p_quiz_id, p_visitor_id,
    left(coalesce(nullif(trim(p_player_name), ''), 'Anonymous'), 40),
    score_q, total_q, right_ids
  )
  returning * into attempt_row;

  return jsonb_build_object(
    'id', attempt_row.id,
    'quiz_id', attempt_row.quiz_id,
    'visitor_id', attempt_row.visitor_id,
    'player_name', attempt_row.player_name,
    'score', attempt_row.score,
    'total', attempt_row.total,
    'answers', attempt_row.answers,
    'created_at', attempt_row.created_at,
    'correct_indexes', correct_indexes
  );
end; $$;

-- Attempts: owner/admin see all; everyone else only when the
-- leaderboard is public, or their own browser's plays. Other
-- players' visitor ids come back hashed, enough to group the
-- board, useless for impersonating a browser.
create or replace function public.fetch_quiz_attempts(p_quiz_id uuid, p_visitor_id text)
returns table (
  id uuid, quiz_id uuid, visitor_id text, player_name text,
  score integer, total integer, answers jsonb, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select a.id, a.quiz_id,
         case when public.caller_owns_profile(q.profile_id) or public.caller_is_admin()
                   or a.visitor_id = p_visitor_id
              then a.visitor_id else md5(a.visitor_id) end,
         a.player_name, a.score, a.total, a.answers, a.created_at
  from public.quiz_attempts a
  join public.quizzes q on q.id = a.quiz_id
  where a.quiz_id = p_quiz_id
    and (
      q.leaderboard_public
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
      or a.visitor_id = p_visitor_id
    )
  order by a.created_at desc;
$$;

-- ---------------------------------------------------------------
-- Grants: column-level, least privilege. Revoke first so no
-- older broad grant survives.
-- ---------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
revoke all on public.entries from anon, authenticated;
revoke all on public.questions from anon, authenticated;
revoke all on public.reactions from anon, authenticated;
revoke all on public.capsules from anon, authenticated;
revoke all on public.capsule_contributions from anon, authenticated;
revoke all on public.quizzes from anon, authenticated;
revoke all on public.quiz_questions from anon, authenticated;
revoke all on public.quiz_attempts from anon, authenticated;

-- Public profile columns: what a wall shows a visitor. No auth
-- id, no notification switch, no admin flag.
grant select (id, username, display_name, theme, wall_open, suspended,
              created_at, custom_prompt, custom_theme, theme_overrides,
              bio, social_links, sections, qotd, featured_entry_id,
              wallpaper_url, wallpaper_text_color)
  on public.profiles to anon, authenticated;
grant insert (username, display_name, theme, custom_theme, auth_user_id)
  on public.profiles to authenticated;
grant update (display_name, theme, custom_theme, theme_overrides,
              wallpaper_url, wallpaper_text_color, wall_open,
              email_notifications, custom_prompt, suspended, bio,
              social_links, sections, qotd, featured_entry_id)
  on public.profiles to authenticated;

-- Entries/questions: id-only direct reads, inserts with sender
-- recording, owner moderation of visibility/favourite/answer/
-- publish only. Reveal date, sender columns and message text
-- are not owner-editable through the API.
grant select (id, profile_id) on public.entries to anon, authenticated;
grant insert (id, profile_id, name, message, color, shape, is_visible,
              is_private, reveal_date, sender_username, sender_hidden,
              sender_visitor_id)
  on public.entries to anon, authenticated;
grant update (is_visible, is_favorite) on public.entries to authenticated;
grant delete on public.entries to authenticated;

grant select (id, profile_id) on public.questions to anon, authenticated;
grant insert (id, profile_id, name, question, is_anonymous,
              sender_username, sender_visitor_id)
  on public.questions to anon, authenticated;
grant update (answer, is_published, answered_at) on public.questions to authenticated;
grant delete on public.questions to authenticated;

grant select on public.capsules to anon, authenticated;
grant insert (profile_id, title, reveal_date) on public.capsules to authenticated;
grant update (title, reveal_date) on public.capsules to authenticated;
grant delete on public.capsules to authenticated;
grant insert (capsule_id, name, message, sender_username, sender_visitor_id)
  on public.capsule_contributions to anon, authenticated;

grant select on public.quizzes to anon, authenticated;
grant insert (profile_id, title, leaderboard_public, closed) on public.quizzes to authenticated;
grant update (title, leaderboard_public, closed, killer_question_id) on public.quizzes to authenticated;
grant delete on public.quizzes to authenticated;

grant select (id, quiz_id, "position") on public.quiz_questions to authenticated;
grant insert (quiz_id, question, kind, options, correct_index, "position")
  on public.quiz_questions to authenticated;
grant update (question, kind, options, correct_index, "position")
  on public.quiz_questions to authenticated;
grant delete on public.quiz_questions to authenticated;
-- quiz_attempts and reactions: no direct grants, functions only.

grant select on public.entries_public to anon, authenticated;
grant select on public.questions_public to anon, authenticated;
grant select on public.capsule_contributions_public to anon, authenticated;
grant select on public.sealed_entries to anon, authenticated;

revoke execute on function public.fetch_wall_entries(uuid) from public;
revoke execute on function public.fetch_wall_questions(uuid) from public;
revoke execute on function public.fetch_reactions(uuid[], text) from public;
revoke execute on function public.toggle_reaction(uuid, text, text) from public;
revoke execute on function public.fetch_quiz_questions(uuid) from public;
revoke execute on function public.submit_quiz_attempt(uuid, text, text, jsonb) from public;
revoke execute on function public.fetch_quiz_attempts(uuid, text) from public;
revoke execute on function public.my_profile() from public, anon;
revoke execute on function public.all_profiles_admin() from public, anon;
grant execute on function public.fetch_wall_entries(uuid) to anon, authenticated;
grant execute on function public.fetch_wall_questions(uuid) to anon, authenticated;
grant execute on function public.fetch_reactions(uuid[], text) to anon, authenticated;
grant execute on function public.toggle_reaction(uuid, text, text) to anon, authenticated;
grant execute on function public.fetch_quiz_questions(uuid) to anon, authenticated;
grant execute on function public.submit_quiz_attempt(uuid, text, text, jsonb) to anon, authenticated;
grant execute on function public.fetch_quiz_attempts(uuid, text) to anon, authenticated;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.all_profiles_admin() to authenticated;

-- Realtime payloads carry whole rows to subscribed browsers,
-- sender columns included. The app polls instead now.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'entries'
  ) then
    alter publication supabase_realtime drop table public.entries;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'questions'
  ) then
    alter publication supabase_realtime drop table public.questions;
  end if;
end $$;

commit;
