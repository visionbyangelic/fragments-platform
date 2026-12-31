-- 028: anonymous write throttling (31 Dec 2026).
--
-- Visitors write straight to Supabase with the public key, so
-- the throttle has to live in the database, not only in the
-- app. Before this, shape and size were checked but frequency
-- was not: one script could fill a wall, a poll, a quiz board
-- or the reports table with small rows and eat the free tier.
--
-- How it works: every anonymous insert claims a slot in
-- rate_limit_events first, keyed by a hash of the caller
-- address plus the wall and action. A fresh fake visitor id
-- does not help, because the address is in the key. The claim
-- is atomic under an advisory lock, so parallel requests
-- cannot all slip past the same count. Server routes use the
-- same claim function for signup, login, recovery and reset
-- tallies, replacing count-then-insert races there too.
--
-- The wall owner and the platform admin are not throttled on
-- their own wall. Service role writes (server routes, SQL
-- editor, migrations) are not throttled.
--
-- Captcha is deliberately not in this migration. Turnstile
-- needs a Cloudflare account, a site key in the browser and a
-- secret key on the server. Rate limits land now; the setup
-- step for captcha is recorded with the security report.
--
-- Safe to run more than once. Run before deploying the app
-- code that maps rate_limited errors to friendly messages;
-- older app code still works, it just shows the raw message.

begin;

-- Preflight: fragments live in public.entries. There is no
-- public.fragments table in this schema. Fail clearly before
-- changing anything if an earlier migration is missing.
do $$
declare
  missing text;
begin
  select string_agg(name, ', ') into missing
  from unnest(array[
    'public.entries', 'public.questions',
    'public.capsule_contributions', 'public.capsules',
    'public.poll_votes', 'public.polls', 'public.reactions',
    'public.quiz_attempts', 'public.quizzes', 'public.reports'
  ]) as name
  where to_regclass(name) is null;
  if missing is not null then
    raise exception 'migration 028 missing tables: %', missing;
  end if;
end $$;

create table if not exists public.rate_limit_events (
  id bigint generated always as identity primary key,
  bucket text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limit_events_bucket_idx
  on public.rate_limit_events (bucket, created_at desc);
alter table public.rate_limit_events enable row level security;
revoke all on public.rate_limit_events from public, anon, authenticated;

-- Claim one slot. Returns true when the caller is inside the
-- allowance, false when the bucket is full for the window.
-- The advisory lock is per bucket, so claims for one bucket
-- serialise and the count cannot be raced, while unrelated
-- buckets never wait on each other.
create or replace function public.claim_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  used integer;
begin
  if p_bucket is null or char_length(p_bucket) > 200
     or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_bucket, 0));
  delete from public.rate_limit_events
   where bucket = p_bucket
     and created_at < now() - make_interval(secs => p_window_seconds);
  select count(*) into used
    from public.rate_limit_events
   where bucket = p_bucket;
  if used >= p_limit then
    return false;
  end if;
  insert into public.rate_limit_events (bucket) values (p_bucket);
  return true;
end; $$;
revoke all on function public.claim_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_rate_limit(text, integer, integer)
  to service_role;

-- The caller address as PostgREST saw it, hashed. The raw
-- address is never stored. Behind the platform proxy the last
-- x-forwarded-for hop is the one the proxy appended, matching
-- what the server routes already trust. Direct database
-- callers with no headers share one bucket, which is the
-- strict direction.
create or replace function public.request_ip_hash()
returns text language plpgsql stable security definer set search_path = public as $$
declare
  headers jsonb;
  forwarded text;
  ip text;
begin
  begin
    headers := coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb,
      '{}'::jsonb
    );
  exception when others then
    headers := '{}'::jsonb;
  end;
  ip := nullif(btrim(coalesce(headers ->> 'x-real-ip', '')), '');
  if ip is null then
    forwarded := coalesce(headers ->> 'x-forwarded-for', '');
    ip := nullif(btrim(split_part(forwarded, ',', -1)), '');
  end if;
  return md5(coalesce(ip, 'unknown'));
end; $$;
revoke all on function public.request_ip_hash()
  from public, anon, authenticated;

-- One guard for every visitor write. Arguments: action name,
-- short limit, short window seconds, hour limit. The wall is
-- worked out per table. Reports get their own tighter call
-- shape through the same function with smaller numbers.
create or replace function public.guard_visitor_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  action_name text := tg_argv[0];
  short_limit integer := tg_argv[1]::integer;
  short_window integer := tg_argv[2]::integer;
  hour_limit integer := tg_argv[3]::integer;
  wall_id uuid;
  ip_hash text;
begin
  if auth.role() is null or auth.role() = 'service_role' then
    return new;
  end if;

  if tg_table_name in ('entries', 'questions', 'reports') then
    wall_id := new.profile_id;
  elsif tg_table_name = 'capsule_contributions' then
    select profile_id into wall_id from public.capsules where id = new.capsule_id;
  elsif tg_table_name = 'poll_votes' then
    select profile_id into wall_id from public.polls where id = new.poll_id;
  elsif tg_table_name = 'reactions' then
    select profile_id into wall_id from public.entries where id = new.entry_id;
  elsif tg_table_name = 'quiz_attempts' then
    select profile_id into wall_id from public.quizzes where id = new.quiz_id;
  end if;

  -- The owner writing on their own wall, and the platform
  -- admin, are never throttled.
  if wall_id is not null
     and (public.caller_owns_profile(wall_id) or public.caller_is_admin()) then
    return new;
  end if;

  ip_hash := public.request_ip_hash();

  if not public.claim_rate_limit(
       action_name || ':wall:' || coalesce(wall_id::text, 'none') || ':' || ip_hash,
       short_limit, short_window) then
    raise exception 'rate_limited: too many tries from here, wait a bit and try again'
      using errcode = 'P0001';
  end if;
  if not public.claim_rate_limit(
       action_name || ':hour:' || coalesce(wall_id::text, 'none') || ':' || ip_hash,
       hour_limit, 3600) then
    raise exception 'rate_limited: too many tries from here, wait a bit and try again'
      using errcode = 'P0001';
  end if;
  -- One address across every wall, so spreading spam over
  -- many walls does not reset the allowance.
  if not public.claim_rate_limit(
       action_name || ':all:' || ip_hash,
       hour_limit * 3, 3600) then
    raise exception 'rate_limited: too many tries from here, wait a bit and try again'
      using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke all on function public.guard_visitor_write()
  from public, anon, authenticated;

-- Fragments, questions and capsule notes: a person leaving
-- kind words never hits 5 in 10 minutes on one wall. A script
-- does.
drop trigger if exists throttle_entries on public.entries;
create trigger throttle_entries before insert on public.entries
  for each row execute function public.guard_visitor_write('fragment', 5, 600, 20);
drop trigger if exists throttle_questions on public.questions;
create trigger throttle_questions before insert on public.questions
  for each row execute function public.guard_visitor_write('question', 5, 600, 20);
drop trigger if exists throttle_capsule_contributions on public.capsule_contributions;
create trigger throttle_capsule_contributions before insert on public.capsule_contributions
  for each row execute function public.guard_visitor_write('capsule', 5, 600, 20);

-- Poll votes and quiz attempts: one real vote or play per
-- browser already, this caps fake-browser floods by address.
drop trigger if exists throttle_poll_votes on public.poll_votes;
create trigger throttle_poll_votes before insert on public.poll_votes
  for each row execute function public.guard_visitor_write('vote', 10, 600, 30);
drop trigger if exists throttle_quiz_attempts on public.quiz_attempts;
create trigger throttle_quiz_attempts before insert on public.quiz_attempts
  for each row execute function public.guard_visitor_write('quiz', 10, 600, 30);

-- Reactions: tapping hearts down a wall is normal, so the
-- allowance is wide. It still stops a flood script.
drop trigger if exists throttle_reactions on public.reactions;
create trigger throttle_reactions before insert on public.reactions
  for each row execute function public.guard_visitor_write('reaction', 30, 600, 120);

-- Reports: capped separately and tightly. Three an hour on
-- one wall from one address is plenty for a real report.
drop trigger if exists throttle_reports on public.reports;
create trigger throttle_reports before insert on public.reports
  for each row execute function public.guard_visitor_write('report', 3, 3600, 3);

commit;
