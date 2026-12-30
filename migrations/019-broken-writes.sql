-- 019: repair the writes 009 broke by accident (30 Dec 2026).
--
-- Migration 009 moved profiles to column-level grants and
-- rebuilt the policies on the tables it touched so owner checks
-- go through the security definer helpers (caller_owns_profile,
-- caller_is_admin) instead of subqueries reading
-- profiles.auth_user_id, a column browsers may no longer select.
-- Four tables were not in 009's rebuild list and kept their
-- 008 policies, which still subquery profiles.auth_user_id.
-- Postgres checks column privileges for subqueries inside a
-- policy, so every write those policies guard now fails with
-- "permission denied for column auth_user_id", even for the
-- wall's owner:
--
--   polls             creating, closing or deleting a poll
--   fragment_replies  the owner's reply from the inbox
--   collections       creating a collection (and reading them)
--   collection_items  filing a fragment into a collection
--
-- The same leftover sits on profiles itself: the platform
-- admin update policy subqueries profiles.auth_user_id and
-- is_platform_admin, neither of which is selectable any more.
-- Permissive policies are all evaluated, so that one policy
-- refuses every profile update, including the owner saving
-- their introduction, even though the owner policy beside it
-- is fine.
--
-- And one grant was simply missed in 009: capsule
-- contributions insert a browser-minted id (the notify route
-- needs it, same as fragments, questions and poll votes), but
-- the insert grant on capsule_contributions never named id,
-- so contributing to a capsule was refused outright.
--
-- Asking a question needed no database change: the app named
-- is_published, answer and answered_at in its insert, columns
-- 009 deliberately does not grant, and the app now leaves them
-- to their defaults instead. Nothing here grants them, so a
-- sender still cannot publish or answer their own question.
--
-- This migration rebuilds the leftover policies on the same
-- helpers 009 used, with exactly the same meaning: owner only
-- where it was owner only, admin where it was admin. No grant
-- widens beyond the one missing id column.
--
-- Safe to run more than once. The matching app code works
-- before this runs for questions; polls, replies, collections,
-- capsule contributions and profile saves start working once
-- this has applied, with no deploy order to mind.

begin;

-- ---------------------------------------------------------------
-- 1. The missing grant: a contribution's browser-minted id.
-- ---------------------------------------------------------------
grant insert (id) on public.capsule_contributions
  to anon, authenticated;

-- ---------------------------------------------------------------
-- 2. Owner-of-a-fragment helper, in the shape of
--    caller_owns_profile. A reply policy cannot subquery
--    entries directly: entries reads are id-only and a sealed
--    fragment is invisible to that read even for its owner, so
--    the check belongs in a definer function. It only ever
--    answers questions about the caller themself.
-- ---------------------------------------------------------------
create or replace function public.caller_owns_entry(p_entry_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.entries e
    join public.profiles p on p.id = e.profile_id
    where e.id = p_entry_id and p.auth_user_id = auth.uid()
  );
$$;
revoke execute on function public.caller_owns_entry(uuid) from public;
grant execute on function public.caller_owns_entry(uuid)
  to anon, authenticated;

-- ---------------------------------------------------------------
-- 3. Profiles: both update policies through the helpers, so
--    no policy subqueries a column browsers cannot select.
--    Meaning unchanged: the owner updates their own profile,
--    the platform admin updates any.
-- ---------------------------------------------------------------
drop policy if exists "owners update their profile" on public.profiles;
create policy "owners update their profile" on public.profiles
  for update to authenticated
  using (public.caller_owns_profile(id))
  with check (public.caller_owns_profile(id));
drop policy if exists "platform admins update any profile" on public.profiles;
create policy "platform admins update any profile" on public.profiles
  for update to authenticated
  using (public.caller_is_admin()) with check (true);

-- ---------------------------------------------------------------
-- 4. Polls: public to read, only the wall's owner writes.
-- ---------------------------------------------------------------
drop policy if exists "owners manage polls" on public.polls;
create policy "owners manage polls" on public.polls
  for insert to authenticated
  with check (public.caller_owns_profile(profile_id));
drop policy if exists "owners update polls" on public.polls;
create policy "owners update polls" on public.polls
  for update to authenticated
  using (public.caller_owns_profile(profile_id))
  with check (public.caller_owns_profile(profile_id));
drop policy if exists "owners delete polls" on public.polls;
create policy "owners delete polls" on public.polls
  for delete to authenticated
  using (public.caller_owns_profile(profile_id));

-- ---------------------------------------------------------------
-- 5. Owner replies: public to read, only the fragment's owner
--    writes. The upsert in the app needs both the insert and
--    the update policy, as before.
-- ---------------------------------------------------------------
drop policy if exists "owners manage replies" on public.fragment_replies;
create policy "owners manage replies" on public.fragment_replies
  for insert to authenticated
  with check (public.caller_owns_entry(entry_id));
drop policy if exists "owners update replies" on public.fragment_replies;
create policy "owners update replies" on public.fragment_replies
  for update to authenticated
  using (public.caller_owns_entry(entry_id))
  with check (public.caller_owns_entry(entry_id));
drop policy if exists "owners delete replies" on public.fragment_replies;
create policy "owners delete replies" on public.fragment_replies
  for delete to authenticated
  using (public.caller_owns_entry(entry_id));

-- ---------------------------------------------------------------
-- 6. Collections are the owner's alone, items included. The
--    items check reads collections, whose own policy now goes
--    through the helper, so the owner sees their collection
--    row and nobody else sees anything.
-- ---------------------------------------------------------------
drop policy if exists "owners manage collections" on public.collections;
create policy "owners manage collections" on public.collections
  for all to authenticated
  using (public.caller_owns_profile(profile_id))
  with check (public.caller_owns_profile(profile_id));
drop policy if exists "owners manage collection items" on public.collection_items;
create policy "owners manage collection items" on public.collection_items
  for all to authenticated
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and public.caller_owns_profile(c.profile_id)
    )
  )
  with check (
    exists (
      select 1 from public.collections c
      where c.id = collection_id
        and public.caller_owns_profile(c.profile_id)
    )
  );

-- ---------------------------------------------------------------
-- 7. Letters: same leftover 008 policy, owner's alone.
-- ---------------------------------------------------------------
drop policy if exists "owners manage letters" on public.letters;
create policy "owners manage letters" on public.letters
  for all to authenticated
  using (public.caller_owns_profile(profile_id))
  with check (public.caller_owns_profile(profile_id));

commit;
