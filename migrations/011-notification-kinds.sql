-- Owner email notifications learn three new kinds (29 Dec 2026).
-- Run this once in the Supabase SQL editor. Safe to run more than
-- once: the table is created only if missing, and the kind check
-- is dropped and re-added with the same definition either way.
--
-- Migration 001 made notification_log accept only 'fragment' and
-- 'question'. The notify route now also emails the owner when
-- someone adds to a time capsule, votes in a poll, or plays a
-- quiz, and each of those needs a dedupe row here or the route
-- (correctly) sends nothing. Fragment and question emails work
-- before this runs; the three new kinds start once it has.

create table if not exists public.notification_log (
  kind text not null,
  row_id uuid not null,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (kind, row_id)
);

alter table public.notification_log
  drop constraint if exists notification_log_kind_check;

alter table public.notification_log
  add constraint notification_log_kind_check
  check (kind in ('fragment', 'question', 'capsule', 'poll', 'quiz'));

-- Nobody reads this table from the app; only the server route
-- (service role key) touches it. Keep it that way if the table
-- was just created above.
alter table public.notification_log enable row level security;
revoke all on public.notification_log from anon, authenticated;
