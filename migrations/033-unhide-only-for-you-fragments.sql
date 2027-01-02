-- 033: only-for-you fragments arrive hidden; the owner can
-- unhide one onto the wall (2 Jan 2027).
--
-- There is no separate private/public switch. Hide/Show is
-- the one visibility control: a fragment sent "only for you"
-- is stored hidden from the page automatically, Unhide is
-- its Show, and the ordinary Hide button hides it again.
-- The app confirms plainly before unhiding, because the
-- sender sent it only for the owner.
--
-- Unhide is a database function, not a broad update grant
-- on entries.is_private. The function checks that the
-- caller owns the wall (or is platform admin), and unhiding
-- is refused while a fragment is safety-held, waiting for
-- approval, or sealed before its opening day.
--
-- A trigger keeps every private row hidden on insert and
-- update, however the write is attempted, and repeats the
-- unhide gates for any direct private-to-public update.
-- Existing private rows are backfilled to hidden. Visitor
-- read paths already excluded them, so nothing that was
-- off the wall comes onto it.
--
-- Sealed fragments live in public.entries. There is no
-- public.messages table in this schema. The preflight names
-- the real table, columns and helper functions and fails
-- clearly before changing anything if any are missing.
--
-- Safe to run more than once. Run after 032.

begin;

do $$
declare
  missing text;
begin
  if to_regclass('public.entries') is null then
    raise exception 'migration 033 missing tables: entries';
  end if;

  select string_agg(c.column_name, ', ' order by c.column_name)
    into missing
  from (values
    ('id'), ('profile_id'), ('name'), ('is_visible'),
    ('is_private'), ('pending_approval'), ('safety_flag'),
    ('reveal_date'), ('created_at')
  ) as c(column_name)
  where not exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public'
      and col.table_name = 'entries'
      and col.column_name = c.column_name
  );
  if missing is not null then
    raise exception 'migration 033 missing entries columns: %', missing;
  end if;

  select string_agg(f, ', ' order by f) into missing
  from unnest(array[
    'public.caller_owns_profile(uuid)',
    'public.caller_is_admin()'
  ]) as f
  where to_regprocedure(f) is null;
  if missing is not null then
    raise exception 'migration 033 missing functions: %', missing;
  end if;
end $$;

-- Private means hidden, enforced on every insert and on
-- every update that touches either flag. Unhiding clears
-- is_private and sets is_visible in the same update, so it
-- passes; approving a private fragment settles its wait
-- while this keeps it off the wall. The unhide gates are
-- repeated here so they cannot be bypassed by naming
-- is_private some other way.
create or replace function public.guard_entry_visibility_change()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_private then
    new.is_visible := false;
  elsif tg_op = 'UPDATE' and old.is_private then
    if new.safety_flag is not null then
      raise exception 'Approve this flagged fragment before you can unhide it.';
    end if;
    if new.pending_approval then
      raise exception 'Approve this fragment before you can unhide it.';
    end if;
    if new.reveal_date is not null and new.reveal_date > now() then
      raise exception 'This sealed fragment cannot be unhidden before it opens.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_entry_visibility_change()
  from public, anon, authenticated;
drop trigger if exists entries_private_hidden_guard on public.entries;
create trigger entries_private_hidden_guard
  before insert or update of is_private, is_visible on public.entries
  for each row execute function public.guard_entry_visibility_change();

-- Existing only-for-you fragments were kept off the wall by
-- the private mark alone. Store them hidden too, so the
-- model is the same for old and new fragments.
update public.entries
set is_visible = false
where is_private and is_visible;

-- The owner control itself. Only the wall owner or platform
-- admin, checked here; the row is locked while it changes.
-- Returns false when there is no such fragment for this
-- caller, so existence is not leaked to other accounts.
-- Unhiding an already-unhidden fragment is a no-op success,
-- so a double tap cannot fail.
drop function if exists public.unhide_private_entry(uuid);
create function public.unhide_private_entry(p_entry_id uuid)
returns boolean language plpgsql security definer
set search_path = public as $$
declare
  target public.entries%rowtype;
begin
  select e.* into target
  from public.entries e
  where e.id = p_entry_id
    and (
      public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  for update;
  if not found then
    return false;
  end if;

  if not target.is_private then
    return true;
  end if;

  if target.safety_flag is not null then
    raise exception 'Approve this flagged fragment before you can unhide it.';
  end if;
  if target.pending_approval then
    raise exception 'Approve this fragment before you can unhide it.';
  end if;
  if target.reveal_date is not null and target.reveal_date > now() then
    raise exception 'This sealed fragment cannot be unhidden before it opens.';
  end if;

  update public.entries e
  set is_private = false,
      is_visible = true
  where e.id = p_entry_id;
  return true;
end;
$$;
revoke execute on function public.unhide_private_entry(uuid)
  from public, anon;
grant execute on function public.unhide_private_entry(uuid)
  to authenticated;

-- The owner's sealed list now says whether a sealed
-- fragment was sent only for them, so approving one can
-- honestly say it stays hidden. The message still never
-- returns through this function.
drop function if exists public.fetch_owner_sealed(uuid);
create function public.fetch_owner_sealed(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, reveal_date timestamptz,
  created_at timestamptz, is_visible boolean, pending_approval boolean,
  safety_flag text, is_private boolean
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.reveal_date, e.created_at,
         e.is_visible, e.pending_approval, e.safety_flag,
         e.is_private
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
revoke execute on function public.fetch_owner_sealed(uuid)
  from public, anon;
grant execute on function public.fetch_owner_sealed(uuid)
  to authenticated;

commit;
