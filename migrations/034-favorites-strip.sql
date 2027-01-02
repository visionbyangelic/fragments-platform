-- 034: Favorites strip pagination and counts (2 Jan 2027).
--
-- Public kept fragments get their own horizontal strip and
-- See all shelf. Latest therefore leaves public favorites
-- out in the database page read itself, not after a page of
-- 50 has already been chosen, so pagination and the Load
-- more count stay honest past the first page.
--
-- Favorites themselves are read through entries_public,
-- which already excludes private, hidden, pending,
-- safety-held, not-yet-open sealed and suspended-wall rows.
-- A private kept fragment joins Favorites only after the
-- owner unhides it. Featured data is untouched: featured
-- favorites lead the strip in the app, featured fragments
-- that are not kept still lead Latest here.
--
-- Sealed fragments live in public.entries. There is no
-- public.messages table in this schema. The preflight names
-- the real table, columns and helper functions and fails
-- clearly before changing anything if any are missing.
--
-- Safe to run more than once. Run after 033.

begin;

do $$
declare
  missing text;
begin
  if to_regclass('public.entries') is null then
    raise exception 'migration 034 missing tables: entries';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'migration 034 missing tables: profiles';
  end if;

  select string_agg(c.column_name, ', ' order by c.column_name)
    into missing
  from (values
    ('id'), ('profile_id'), ('name'), ('message'), ('color'),
    ('shape'), ('is_visible'), ('is_private'), ('is_favorite'),
    ('pending_approval'), ('safety_flag'), ('reveal_date'),
    ('sender_username'), ('sender_hidden'), ('created_at')
  ) as c(column_name)
  where not exists (
    select 1 from information_schema.columns col
    where col.table_schema = 'public'
      and col.table_name = 'entries'
      and col.column_name = c.column_name
  );
  if missing is not null then
    raise exception 'migration 034 missing entries columns: %', missing;
  end if;

  select string_agg(f, ', ' order by f) into missing
  from unnest(array[
    'public.caller_owns_profile(uuid)',
    'public.caller_is_admin()',
    'public.wall_visible_to_caller(uuid)'
  ]) as f
  where to_regprocedure(f) is null;
  if missing is not null then
    raise exception 'migration 034 missing functions: %', missing;
  end if;
end $$;

-- The strip and See all read newest public favorites for
-- one wall. This partial index keeps that read small even
-- on a wall with years of fragments.
create index if not exists entries_public_favorites_idx
  on public.entries (profile_id, created_at desc, id desc)
  where is_favorite and is_visible and not is_private
    and pending_approval = false and safety_flag is null;

-- Latest page read, with one new switch. The old signature
-- is dropped so named-argument calls cannot land on an
-- ambiguous overload; the new argument defaults false, so
-- older app builds keep working unchanged.
drop function if exists public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean);
drop function if exists public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean, boolean);
create function public.fetch_wall_entries_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null,
  p_search text default null,
  p_featured_ids uuid[] default '{}',
  p_favourites_only boolean default false,
  p_exclude_favorites boolean default false
) returns table (
  id uuid, profile_id uuid, name text, message text, color text,
  shape text, is_visible boolean, pending_approval boolean,
  safety_flag text,
  is_private boolean, is_favorite boolean,
  reveal_date timestamptz,
  sender_username text, sender_hidden boolean, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.pending_approval,
         case when public.caller_owns_profile(e.profile_id)
                   or public.caller_is_admin()
              then e.safety_flag end,
         e.is_private, e.is_favorite, e.reveal_date,
         case when (public.caller_owns_profile(e.profile_id) or public.caller_is_admin())
                   and not e.sender_hidden
              then e.sender_username end,
         e.sender_hidden, e.created_at
  from public.entries e
  where e.profile_id = p_profile_id
    and public.wall_visible_to_caller(e.profile_id)
    and (e.reveal_date is null or e.reveal_date <= now())
    and (
      (e.is_visible = true and e.is_private = false
       and e.pending_approval = false and e.safety_flag is null)
      or public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
    and (not coalesce(p_favourites_only, false) or e.is_favorite)
    -- Public favorites live in Favorites, not Latest.
    -- Hidden kept fragments stay in the owner's Latest,
    -- dimmed, because they are not on the public shelf.
    and (
      not coalesce(p_exclude_favorites, false)
      or not (
        e.is_favorite and e.is_visible and not e.is_private
        and e.pending_approval = false and e.safety_flag is null
      )
    )
    and (
      p_search is null or btrim(p_search) = ''
      or e.message ilike '%' || btrim(p_search) || '%'
      or coalesce(e.name, '') ilike '%' || btrim(p_search) || '%'
    )
    and (
      p_before_created is null
      or (
        (e.created_at, e.id) < (p_before_created, p_before_id)
        and not (e.id = any(coalesce(p_featured_ids, '{}')))
      )
    )
  order by
    case when p_before_created is null
              and (p_search is null or btrim(p_search) = '')
              and e.id = any(coalesce(p_featured_ids, '{}'))
         then array_position(p_featured_ids, e.id)
         else 100 end,
    e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 51);
$$;
revoke execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean, boolean) from public;
grant execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean, boolean) to anon, authenticated;

-- Counts gain public favorites, so Latest can say how many
-- latest fragments remain after the shelf is taken out.
create or replace function public.fetch_wall_counts(p_profile_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.wall_visible_to_caller(p_profile_id)
    then jsonb_build_object(
      'fragments', 0, 'sealed', 0, 'reactions', 0, 'qa', 0,
      'favorites', 0
    )
    else jsonb_build_object(
      'fragments', (select count(*) from public.entries e
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null
          and (e.reveal_date is null or e.reveal_date <= now())),
      'favorites', (select count(*) from public.entries e
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private and e.is_favorite
          and e.pending_approval = false and e.safety_flag is null
          and (e.reveal_date is null or e.reveal_date <= now())),
      'sealed', (select count(*) from public.entries e
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null
          and e.reveal_date is not null and e.reveal_date > now()),
      'reactions', (select count(*) from public.reactions r
        join public.entries e on e.id = r.entry_id
        where e.profile_id = p_profile_id and e.is_visible
          and not e.is_private
          and e.pending_approval = false and e.safety_flag is null),
      'qa', (select count(*) from public.questions q
        where q.profile_id = p_profile_id and q.is_published
          and q.pending_approval = false and q.owner_hidden = false
          and q.safety_flag is null)
    ) end;
$$;
revoke execute on function public.fetch_wall_counts(uuid) from public;
grant execute on function public.fetch_wall_counts(uuid) to anon, authenticated;

commit;
