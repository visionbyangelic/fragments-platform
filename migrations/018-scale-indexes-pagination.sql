-- 018: scale on the free tier (30 Dec 2026).
-- Indexes for the joins/filters walls actually run, paged wall
-- reads (latest 50 + cursor, featured first, server search),
-- and one counts call for the stats row. App code falls back
-- to the old unbounded reads until this lands, so deploy
-- order is not fragile. Safe to run more than once.
begin;

create index if not exists entries_profile_created_idx
  on public.entries(profile_id, created_at desc, id desc);
create index if not exists questions_profile_created_idx
  on public.questions(profile_id, created_at desc, id desc);
create index if not exists reactions_entry_idx
  on public.reactions(entry_id);
create index if not exists poll_votes_poll_option_idx
  on public.poll_votes(poll_id, option_index);
create index if not exists fragment_replies_entry_idx
  on public.fragment_replies(entry_id);
create index if not exists capsules_profile_idx
  on public.capsules(profile_id, created_at desc);
create index if not exists capsule_contributions_capsule_idx
  on public.capsule_contributions(capsule_id, created_at);
create index if not exists polls_profile_idx
  on public.polls(profile_id, created_at desc);
create index if not exists collection_items_collection_idx
  on public.collection_items(collection_id);
create index if not exists entries_profile_reveal_idx
  on public.entries(profile_id, reveal_date)
  where reveal_date is not null;

-- Paged fragments. Same visibility and sender rules as
-- fetch_wall_entries (010); the featured fragment leads the
-- first page only and is excluded afterwards so the cursor
-- never repeats it. Search matches message or signer name.
create or replace function public.fetch_wall_entries_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null,
  p_search text default null,
  p_featured_id uuid default null,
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
        and (p_featured_id is null or e.id <> p_featured_id)
      )
    )
  order by
    case when p_before_created is null
              and (p_search is null or btrim(p_search) = '')
              and e.id = p_featured_id
         then 0 else 1 end,
    e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 51);
$$;
revoke execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid, boolean) from public;
grant execute on function public.fetch_wall_entries_page(uuid, integer, timestamptz, uuid, text, uuid, boolean) to anon, authenticated;

create or replace function public.fetch_wall_questions_page(
  p_profile_id uuid,
  p_limit integer default 50,
  p_before_created timestamptz default null,
  p_before_id uuid default null
) returns table (
  id uuid, profile_id uuid, name text, question text, answer text,
  is_anonymous boolean, is_published boolean, answered_at timestamptz,
  sender_username text, created_at timestamptz, updated_at timestamptz
) language sql stable security definer set search_path = public as $$
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at,
         case when (public.caller_owns_profile(q.profile_id) or public.caller_is_admin())
                   and not q.is_anonymous
              then q.sender_username end,
         q.created_at, q.updated_at
  from public.questions q
  where q.profile_id = p_profile_id
    and (
      q.is_published = true
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
    )
    and (
      p_before_created is null
      or (q.created_at, q.id) < (p_before_created, p_before_id)
    )
  order by q.created_at desc, q.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 51);
$$;
revoke execute on function public.fetch_wall_questions_page(uuid, integer, timestamptz, uuid) from public;
grant execute on function public.fetch_wall_questions_page(uuid, integer, timestamptz, uuid) to anon, authenticated;

-- Stats row in one call, so paged walls still show true totals
-- instead of "however many happen to be loaded".
create or replace function public.fetch_wall_counts(p_profile_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'fragments', (select count(*) from public.entries e
      where e.profile_id = p_profile_id and e.is_visible
        and not e.is_private
        and (e.reveal_date is null or e.reveal_date <= now())),
    'sealed', (select count(*) from public.entries e
      where e.profile_id = p_profile_id and e.is_visible
        and not e.is_private
        and e.reveal_date is not null and e.reveal_date > now()),
    'reactions', (select count(*) from public.reactions r
      join public.entries e on e.id = r.entry_id
      where e.profile_id = p_profile_id and e.is_visible
        and not e.is_private),
    'qa', (select count(*) from public.questions q
      where q.profile_id = p_profile_id and q.is_published
        and q.answer is not null and btrim(q.answer) <> '')
  );
$$;
revoke execute on function public.fetch_wall_counts(uuid) from public;
grant execute on function public.fetch_wall_counts(uuid) to anon, authenticated;

commit;
