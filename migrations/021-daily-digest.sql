-- 021: the once-a-day digest email (30 Dec 2026).
--
-- Per-event notification emails are retired: one fragment used to
-- mean one email, which is a bother at any real volume. Owners now
-- get at most one email a day, only when something landed, sent by
-- the Vercel cron route /api/cron/daily-digest.
--
-- Two pieces of state make that safe:
--   profiles.last_digest_at  where the last sent digest stopped, so
--                            the next one only counts what is newer.
--                            Null means never digested; the first
--                            digest looks back one day, not forever.
--   digest_log               one row per owner per day, inserted
--                            before sending. A cron retry the same
--                            day conflicts and sends nothing twice.
--                            A failed send deletes its row, so the
--                            next run can try again.
--
-- Nobody reads digest_log from the app; only the cron route (service
-- role key) touches it. No grants to anon/authenticated on purpose.

alter table public.profiles
  add column if not exists last_digest_at timestamptz;

create table if not exists public.digest_log (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  digest_date date not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (profile_id, digest_date)
);

alter table public.digest_log enable row level security;
revoke all on public.digest_log from anon, authenticated;
