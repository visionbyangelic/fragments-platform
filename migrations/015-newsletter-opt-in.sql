-- 015: newsletter opt-in (30 Dec 2026).
--
-- Angelic wants user emails saved so a future Fragments
-- Substack/newsletter can collect them. The addresses
-- already live in Supabase Auth; what was missing is
-- consent. This adds an explicit opt-in, default off,
-- asked on the claim screen and changeable any time in
-- the gate, with the moment of consent recorded.
--
-- Export path, for when the newsletter exists: only
-- opted-in addresses may be exported for a Substack
-- import, never the whole user list. In the SQL editor:
--
--   select u.email, p.newsletter_opt_in_at
--   from public.profiles p
--   join auth.users u on u.id = p.auth_user_id
--   where p.newsletter_opt_in
--   order by p.newsletter_opt_in_at;
--
-- Safe to run more than once. The matching app code works
-- before this runs (the claim screen saves consent as a
-- separate best-effort step, and the gate toggle reports
-- honestly if the save fails), so deploy order is not
-- fragile, but consent only records once this has applied.

begin;

alter table public.profiles
  add column if not exists newsletter_opt_in boolean not null default false,
  add column if not exists newsletter_opt_in_at timestamptz;

-- Consent is the owner's private business: no public read,
-- unlike the profile fields a visitor's browser paints.
-- Only the signed-in owner can write it, through the same
-- row policy as the other profile fields. my_profile
-- returns the whole row, so the gate reads it with no
-- function change.
grant update (newsletter_opt_in, newsletter_opt_in_at)
  on public.profiles to authenticated;

commit;
