-- 032: sealed messages get an obvious opening moment, and
-- sealed / Future Me reminders can be sent once (1 Jan 2027).
--
-- Before this, a sealed fragment whose day arrived simply
-- joined the wall by its original date, buried under newer
-- fragments, with no Open button anywhere. The owner could
-- not find the thing they had been waiting for.
--
-- sealed_opened_at records the owner's opening tap.
-- sealed_reminder_sent_at and letters.reminder_sent_at make
-- the daily reminder email idempotent: one notice per sealed
-- fragment and per Future Me letter, never daily spam.
--
-- Visitor privacy is unchanged. A future sealed message is
-- still unreadable through every public path. A due public
-- sealed fragment still joins the wall on its day. A due
-- private sealed fragment and a Future Me letter stay
-- owner-only. The reminder email carries no message, no
-- letter and no sender identity, only a notice and a link.
--
-- There is no public.messages table in this schema.
-- Sealed fragments live in public.entries (message is a
-- column there) and Future Me letters live in
-- public.letters. The preflight below names the real
-- tables, columns and helper functions and fails clearly
-- before changing anything if any of them is missing.
--
-- Safe to run more than once. Run after 031.

begin;

do $$
declare
  missing text;
begin
  select string_agg(t, ', ' order by t) into missing
  from unnest(array['profiles', 'entries', 'letters']) as t
  where to_regclass('public.' || t) is null;
  if missing is not null then
    raise exception 'migration 032 missing tables: %', missing;
  end if;

  select string_agg(c.table_name || '.' || c.column_name, ', ' order by 1)
    into missing
  from (values
    ('profiles', 'id'), ('profiles', 'suspended'),
    ('entries', 'id'), ('entries', 'profile_id'),
    ('entries', 'name'), ('entries', 'message'),
    ('entries', 'color'), ('entries', 'shape'),
    ('entries', 'is_visible'), ('entries', 'is_private'),
    ('entries', 'is_favorite'), ('entries', 'pending_approval'),
    ('entries', 'safety_flag'), ('entries', 'reveal_date'),
    ('entries', 'created_at'),
    ('letters', 'id'), ('letters', 'profile_id'),
    ('letters', 'deliver_date'), ('letters', 'opened')
  ) as c(table_name, column_name)
  where not exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public'
      and col.table_name = c.table_name
      and col.column_name = c.column_name
  );
  if missing is not null then
    raise exception 'migration 032 missing columns: %', missing;
  end if;

  select string_agg(f, ', ' order by f) into missing
  from unnest(array[
    'public.caller_owns_profile(uuid)',
    'public.caller_is_admin()'
  ]) as f
  where to_regprocedure(f) is null;
  if missing is not null then
    raise exception 'migration 032 missing functions: %', missing;
  end if;
end $$;

alter table public.entries
  add column if not exists sealed_opened_at timestamptz,
  add column if not exists sealed_reminder_sent_at timestamptz;

alter table public.letters
  add column if not exists reminder_sent_at timestamptz;

create index if not exists entries_sealed_ready_idx
  on public.entries (profile_id, reveal_date)
  where reveal_date is not null and sealed_opened_at is null;

create index if not exists entries_sealed_reminder_idx
  on public.entries (reveal_date)
  where reveal_date is not null
    and sealed_opened_at is null
    and sealed_reminder_sent_at is null;

create index if not exists letters_reminder_idx
  on public.letters (deliver_date)
  where opened = false and reminder_sent_at is null;

-- Due, unopened sealed fragments for the owner, message
-- included. Ownership and the reveal date are checked here,
-- so a future sealed message can never arrive through this
-- function, and visitors get nothing.
drop function if exists public.fetch_owner_sealed_ready(uuid);
create function public.fetch_owner_sealed_ready(p_profile_id uuid)
returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, pending_approval boolean,
  safety_flag text, is_private boolean, is_favorite boolean,
  reveal_date timestamptz, sealed_opened_at timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.pending_approval, e.safety_flag,
         e.is_private, e.is_favorite, e.reveal_date,
         e.sealed_opened_at,
         null::text, true, e.created_at
  from public.entries e
  where e.profile_id = p_profile_id
    and e.reveal_date is not null
    and e.reveal_date <= now()
    and e.sealed_opened_at is null
    and not (e.pending_approval and not e.is_visible)
    and e.safety_flag is null
    and (
      public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  order by e.reveal_date asc;
$$;
revoke execute on function public.fetch_owner_sealed_ready(uuid)
  from public, anon;
grant execute on function public.fetch_owner_sealed_ready(uuid)
  to authenticated;

-- The opening tap. Only the owner, only once the day has
-- arrived, and only the first tap stamps the time.
drop function if exists public.mark_sealed_opened(uuid);
create function public.mark_sealed_opened(p_entry_id uuid)
returns boolean language plpgsql security definer
set search_path = public as $$
declare
  changed integer;
begin
  update public.entries e
  set sealed_opened_at = coalesce(e.sealed_opened_at, now())
  where e.id = p_entry_id
    and e.reveal_date is not null
    and e.reveal_date <= now()
    and (
      public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    );
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;
revoke execute on function public.mark_sealed_opened(uuid)
  from public, anon;
grant execute on function public.mark_sealed_opened(uuid)
  to authenticated;

commit;
