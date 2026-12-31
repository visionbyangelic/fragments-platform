-- 027: feature up to five fragments (31 Dec 2026).
-- featured_entry_id held one fragment. Owners may now
-- feature five; they lead the wall in the order picked.
-- The old column stays for rollback and is backfilled
-- into the array. Run before deploying the matching app
-- code: the paged entries function changes signature.

begin;

alter table public.profiles
  add column if not exists featured_entry_ids uuid[] not null default '{}';

update public.profiles
set featured_entry_ids = array[featured_entry_id]
where featured_entry_id is not null
  and cardinality(featured_entry_ids) = 0;

alter table public.profiles
  drop constraint if exists profiles_featured_entry_ids_max5;
alter table public.profiles
  add constraint profiles_featured_entry_ids_max5
  check (cardinality(featured_entry_ids) <= 5);

grant select (featured_entry_ids) on public.profiles to anon, authenticated;
grant update (featured_entry_ids) on public.profiles to authenticated;

drop function if exists public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid, boolean);

create or replace function public.fetch_wall_entries_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null,
  p_search text default null,
  p_featured_ids uuid[] default '{}',
  p_favourites_only boolean default false
) returns table (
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
    and (not coalesce(p_favourites_only, false) or e.is_favorite)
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
revoke execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean) from public;
grant execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid[], boolean) to anon, authenticated;

commit;
