-- 023: close the doors the app no longer uses, and make the
-- database enforce rules the app already follows (30 Dec 2026).
-- Uploads are gone from the app, so nobody may add a new storage
-- file through the API. Existing pictures keep public read, and
-- an owner can still delete an old wallpaper or banner file.
-- Shared default pictures live in the repo, not in storage.

begin;

drop policy if exists "owners upload wallpapers" on storage.objects;
drop policy if exists "owners upload avatars" on storage.objects;

-- Usernames and profile sizes are checked in the database too,
-- not only in the app. NOT VALID means old rows are never
-- rewritten or rejected; every new write must obey.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_username_format') then
    alter table public.profiles add constraint profiles_username_format
      check (username ~ '^[a-z0-9_]{3,20}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_text_sizes') then
    alter table public.profiles add constraint profiles_text_sizes check (
      char_length(coalesce(display_name, '')) <= 80
      and char_length(coalesce(bio, '')) <= 1000
      and char_length(coalesce(custom_prompt, '')) <= 300
      and char_length(coalesce(qotd, '')) <= 300
      and char_length(coalesce(theme, '')) <= 80
      and char_length(coalesce(wallpaper_url, '')) <= 500
      and char_length(coalesce(wallpaper_text_color, '')) <= 40
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_json_sizes') then
    alter table public.profiles add constraint profiles_json_sizes check (
      octet_length(coalesce(social_links::text, '')) <= 8192
      and octet_length(coalesce(sections::text, '')) <= 8192
      and octet_length(coalesce(custom_theme::text, '')) <= 16384
      and octet_length(coalesce(theme_overrides::text, '')) <= 16384
    ) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'questions_anonymous_name_hidden') then
    alter table public.questions add constraint questions_anonymous_name_hidden
      check (not is_anonymous or name is null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_hidden_name_hidden') then
    alter table public.entries add constraint entries_hidden_name_hidden
      check (not sender_hidden or name is null) not valid;
  end if;
end $$;

-- A poll vote must point at an option the poll really has.
drop policy if exists "anyone can vote" on public.poll_votes;
create policy "anyone can vote" on public.poll_votes for insert
  with check (
    char_length(visitor_id) between 1 and 64
    and exists (
      select 1
      from public.polls p
      join public.profiles pr on pr.id = p.profile_id
      where p.id = poll_id and p.closed = false
        and pr.suspended = false
        and (p.expires_at is null or p.expires_at > now())
        and option_index >= 0
        and option_index < jsonb_array_length(p.options)
    )
  );

-- Capsule notes only while the wall is open, the capsule has
-- not revealed yet, and the wall is not suspended.
drop policy if exists "anyone can contribute" on public.capsule_contributions;
create policy "anyone can contribute" on public.capsule_contributions for insert
  with check (
    exists (
      select 1
      from public.capsules c
      join public.profiles pr on pr.id = c.profile_id
      where c.id = capsule_id
        and pr.wall_open = true
        and pr.suspended = false
        and c.reveal_date > current_date
    )
    and (sender_username is null
         or sender_username = public.caller_username())
    and (sender_visitor_id is null or char_length(sender_visitor_id) <= 64)
  );

-- Owner replies are public only when the fragment they answer
-- is public, visible, revealed, and on a live wall. The owner
-- and admins can always read their own replies.
create or replace function public.reply_is_public(p_entry_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.entries e
    join public.profiles pr on pr.id = e.profile_id
    where e.id = p_entry_id
      and e.is_visible = true
      and e.is_private = false
      and e.pending_approval = false
      and (e.reveal_date is null or e.reveal_date <= current_date)
      and pr.suspended = false
  ) or exists (
    select 1 from public.entries e
    where e.id = p_entry_id
      and (public.caller_owns_profile(e.profile_id) or public.caller_is_admin())
  );
$$;
revoke all on function public.reply_is_public(uuid) from public;
grant execute on function public.reply_is_public(uuid) to anon, authenticated;

drop policy if exists "replies are public" on public.fragment_replies;
create policy "replies are public" on public.fragment_replies for select
  using (public.reply_is_public(entry_id));

-- Reactions obey the owner's switch and only land on public,
-- visible, revealed fragments on live walls. Removing your own
-- reaction always works.
create or replace function public.toggle_reaction(p_entry_id uuid, p_emoji text, p_visitor_id text)
returns boolean language plpgsql security definer set search_path = public as $$
declare deleted integer;
begin
  if p_emoji not in ('heart', 'laugh', 'warm') then
    raise exception 'unknown reaction';
  end if;
  if p_visitor_id is null or char_length(p_visitor_id) > 64 then
    raise exception 'missing visitor id';
  end if;
  delete from public.reactions
   where entry_id = p_entry_id and visitor_id = p_visitor_id and emoji = p_emoji;
  get diagnostics deleted = row_count;
  if deleted > 0 then
    return false;
  end if;
  if not exists (
    select 1
    from public.entries e
    join public.profiles pr on pr.id = e.profile_id
    where e.id = p_entry_id
      and e.is_visible = true
      and e.is_private = false
      and e.pending_approval = false
      and (e.reveal_date is null or e.reveal_date <= current_date)
      and pr.suspended = false
      and pr.reactions_enabled = true
  ) then
    raise exception 'reactions are off for this fragment';
  end if;
  insert into public.reactions (entry_id, visitor_id, emoji)
  values (p_entry_id, p_visitor_id, p_emoji);
  return true;
end; $$;

-- Reaction counts are capped to a page-sized request.
create or replace function public.fetch_reactions(p_entry_ids uuid[], p_visitor_id text)
returns table (entry_id uuid, heart bigint, laugh bigint, warm bigint, mine text[])
language sql stable security definer set search_path = public as $$
  select r.entry_id,
         count(*) filter (where r.emoji = 'heart'),
         count(*) filter (where r.emoji = 'laugh'),
         count(*) filter (where r.emoji = 'warm'),
         coalesce(array_agg(r.emoji) filter (where r.visitor_id = p_visitor_id), '{}')
  from public.reactions r
  where r.entry_id = any(p_entry_ids[1:100])
  group by r.entry_id;
$$;

-- Quiz visitor ids are hashed for everyone except the browser
-- that owns them, owners included. A visitor id can vote and
-- react, so it is never handed to another person raw.
create or replace function public.fetch_quiz_attempts(p_quiz_id uuid, p_visitor_id text)
returns table (
  id uuid, quiz_id uuid, visitor_id text, player_name text,
  score integer, total integer, answers jsonb, created_at timestamptz
) language sql stable security definer set search_path = public as $$
  select a.id, a.quiz_id,
         case when a.visitor_id = p_visitor_id
              then a.visitor_id else md5(a.visitor_id) end,
         a.player_name, a.score, a.total, a.answers, a.created_at
  from public.quiz_attempts a
  join public.quizzes q on q.id = a.quiz_id
  join public.profiles pr on pr.id = q.profile_id
  where a.quiz_id = p_quiz_id
    and (pr.suspended = false
         or public.caller_owns_profile(q.profile_id)
         or public.caller_is_admin())
    and (
      q.leaderboard_public
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
      or a.visitor_id = p_visitor_id
    )
  order by a.created_at desc
  limit 1000;
$$;

-- The one-off profile claim is not a public function.
revoke all on function public.claim_angelic_profile() from public, anon;
grant execute on function public.claim_angelic_profile() to authenticated;

-- Same visitor-id rule in the counted board.
create or replace function public.quiz_summary(p_quiz_id uuid, p_visitor_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  with quiz as (
    select q.*,
           (q.leaderboard_public
            or public.caller_owns_profile(q.profile_id)
            or public.caller_is_admin()) as sees_all
    from public.quizzes q
    where q.id = p_quiz_id
  ),
  -- The plays this caller may count: everyone's when the board
  -- is public or the caller owns the wall, otherwise only
  -- their own browser's.
  scoped as (
    select a.*
    from public.quiz_attempts a, quiz q
    where a.quiz_id = p_quiz_id
      and (q.sees_all or a.visitor_id = p_visitor_id)
  ),
  numbered as (
    select s.*,
           row_number() over (
             partition by s.visitor_id
             order by s.created_at asc, s.id asc
           ) as try_no
    from scoped s
  ),
  -- Each player's best play: the first one that reached their
  -- highest score, so try_no is the tries it took to get there.
  best as (
    select distinct on (n.visitor_id) n.*
    from numbered n
    order by n.visitor_id, n.score desc, n.try_no asc
  ),
  board as (
    select
      case when b.visitor_id = p_visitor_id
           then b.visitor_id else md5(b.visitor_id) end as visitor_id,
      b.player_name,
      b.score,
      b.total,
      b.try_no as attempts,
      case when q.killer_question_id is null then null
           when b.answers is null then null
           else b.answers ? q.killer_question_id::text end as killer_correct,
      b.created_at
    from best b, quiz q
    order by
      b.score desc,
      b.try_no asc,
      case when q.killer_question_id is null then 1
           when b.answers is null then 1
           when b.answers ? q.killer_question_id::text then 0
           else 2 end asc,
      b.created_at asc,
      b.id asc
    limit 10
  ),
  mine as (
    select * from numbered where visitor_id = p_visitor_id
  )
  select coalesce(
    (select jsonb_build_object(
       'leaderboard', coalesce(
         (select jsonb_agg(to_jsonb(board) order by
                    board.score desc, board.attempts asc,
                    case when board.killer_correct is true then 0
                         when board.killer_correct is null then 1
                         else 2 end asc,
                    board.created_at asc)
          from board),
         '[]'::jsonb),
       'total_plays', (select count(*) from scoped),
       'players', (select count(distinct visitor_id) from scoped),
       'my_plays', (select count(*) from mine),
       'my_best', (select max(score) from mine),
       'my_tries', coalesce(
         (select min(try_no) from mine
          where score = (select max(score) from mine)), 0)
     )
     from quiz),
    jsonb_build_object(
      'leaderboard', '[]'::jsonb,
      'total_plays', 0, 'players', 0,
      'my_plays', 0, 'my_best', null, 'my_tries', 0)
  );
$$;

revoke execute on function public.quiz_summary(uuid, text) from public;
grant execute on function public.quiz_summary(uuid, text) to anon, authenticated;


commit;
