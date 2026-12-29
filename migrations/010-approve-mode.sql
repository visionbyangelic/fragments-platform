-- 010: approve-first mode (29 Dec 2026).
--
-- The landing page promised "nothing goes public until you
-- choose it", but every fragment published the moment it was
-- sent. This makes the promise a real setting the owner can
-- turn on:
--
-- 1. profiles.approve_mode: when on, new fragments land hidden
--    in the owner's queue instead of going straight onto the
--    wall. Off by default, so existing walls behave as before.
-- 2. entries.pending_approval: marks a fragment still waiting
--    in that queue, so it can be told apart from one the owner
--    deliberately hid. Approving shows it; keeping it hidden
--    clears the mark and leaves it off the wall.
-- 3. The insert policy enforces it in the database, not just
--    in the app: on an approve-first wall, nobody but the
--    owner can insert a fragment that is already visible, and
--    a waiting mark is only accepted on approve-first walls.
-- 4. fetch_wall_entries also returns pending_approval so the
--    gate can build the queue. Visitors only ever receive
--    visible rows (unchanged from 009), and the mark is a plain
--    boolean, never sender identity.
-- 5. fetch_owner_sealed: a sealed fragment waiting for approval
--    has no public placeholder, so the public sealed view
--    cannot show it to its owner either. This returns sealed
--    rows, pending included, to the owner only, and never
--    returns the message.
--
-- Pending fragments need no new read rules: since 009, visitors
-- only read rows with is_visible = true (the "read entry ids"
-- policy, entries_public, sealed_entries and
-- fetch_wall_entries all say so), while the owner reads their
-- own wall in full. A pending fragment is simply not visible.
--
-- Safe to run more than once. The matching app code works
-- before this runs (approve-first reads as off), so deploy
-- order is not fragile, but the toggle only saves once this
-- has been applied.

begin;

alter table public.profiles
  add column if not exists approve_mode boolean not null default false;
alter table public.entries
  add column if not exists pending_approval boolean not null default false;

-- Column grants, additive on top of 009. approve_mode is public
-- because a sender's browser needs to know their fragment will
-- wait; it says nothing about who sent anything.
grant select (approve_mode) on public.profiles to anon, authenticated;
grant update (approve_mode) on public.profiles to authenticated;
grant insert (pending_approval) on public.entries to anon, authenticated;
grant update (pending_approval) on public.entries to authenticated;

-- Inserts: same sender-recording rules as 009, plus the
-- approve-first rule. On an approve-first wall a fragment from
-- anyone but the owner (or platform admin) must arrive hidden
-- and marked waiting; there is no way to slip one straight
-- onto the wall through the API.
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
          or public.caller_owns_profile(profile_id)
          or public.caller_is_admin()
        )
    )
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );

-- The wall read, with the waiting mark added. Return type
-- changes, so the old function goes first.
drop function if exists public.fetch_wall_entries(uuid);
create function public.fetch_wall_entries(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, pending_approval boolean,
  is_private boolean, is_favorite boolean,
  reveal_date timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.pending_approval, e.is_private,
         e.is_favorite, e.reveal_date,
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
revoke execute on function public.fetch_wall_entries(uuid) from public;
grant execute on function public.fetch_wall_entries(uuid) to anon, authenticated;

-- Sealed fragments for the owner, pending included, message
-- never included. Anyone else gets no rows.
create or replace function public.fetch_owner_sealed(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, reveal_date timestamptz,
  created_at timestamptz, is_visible boolean, pending_approval boolean
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.reveal_date, e.created_at,
         e.is_visible, e.pending_approval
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

commit;
