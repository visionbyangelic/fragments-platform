-- 016: owner reactions switch (30 Dec 2026).
--
-- Angelic's ruling: a wall owner can turn reactions off.
-- Default on, exactly how every wall behaved before. When
-- off, visitors cannot react and reaction buttons and
-- counts hide on the wall, grid tiles included. Existing
-- reaction rows are kept untouched, so turning it back on
-- restores everything as it was.
--
-- Safe to run more than once. The matching app code works
-- before this runs (the public profile fetch steps down
-- past the missing column and reads reactions as on, and
-- the gate switch reports honestly if its save fails), so
-- deploy order is not fragile, but the switch only saves
-- once this has applied.

begin;

alter table public.profiles
  add column if not exists reactions_enabled boolean not null default true;

-- Visitors' browsers read it to know whether to paint the
-- reaction row at all; only the signed-in owner can write
-- it, through the same row policy as the other profile
-- fields. my_profile returns the whole row, so the gate
-- reads it with no function change.
grant select (reactions_enabled)
  on public.profiles to anon, authenticated;
grant update (reactions_enabled)
  on public.profiles to authenticated;

commit;
