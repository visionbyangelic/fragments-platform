-- 029: suspended walls closed at the database door
-- (31 Dec 2026).
--
-- The website already hides a suspended wall, and share
-- cards check suspension. But the public views, read
-- functions and a few select policies never did, so anyone
-- with the public key could still read a suspended wall's
-- already-public fragments, questions, polls, capsules and
-- quiz boards straight from the database. Private, hidden,
-- pending and sealed bodies were never exposed; this closes
-- the moderation bypass for public content.
--
-- Rule after this migration: public reads need
-- suspended = false. The wall's owner and the platform
-- admin keep full read access, so moderation and appeal
-- still work. Writes to a suspended wall were already
-- refused by the insert policies; quiz attempts join them.
--
-- Safe to run more than once. No app code change needed.

begin;

-- Preflight: fragments live in public.entries. There is no
-- public.fragments table in this schema.
do $$
declare
  missing text;
begin
  select string_agg(name, ', ') into missing
  from unnest(array[
    'public.profiles', 'public.entries', 'public.questions',
    'public.capsule_contributions', 'public.capsules',
    'public.polls', 'public.poll_votes', 'public.reactions',
    'public.quizzes', 'public.quiz_questions',
    'public.quiz_attempts'
  ]) as name
  where to_regclass(name) is null;
  if missing is not null then
    raise exception 'migration 029 missing tables: %', missing;
  end if;
end $$;

-- Column preflight. The suspension flag is profiles.suspended.
-- Checking
-- every column used below up front means a rerun after a
-- rolled-back attempt fails with one clear list instead of
-- stopping halfway through the views and functions.
do $$
declare
  missing text;
begin
  select string_agg(want.tbl || '.' || want.col, ', ') into missing
  from (values
    ('profiles', 'id'), ('profiles', 'suspended'),
    ('entries', 'id'), ('entries', 'profile_id'),
    ('entries', 'name'), ('entries', 'message'),
    ('entries', 'color'), ('entries', 'shape'),
    ('entries', 'is_visible'), ('entries', 'is_private'),
    ('entries', 'is_favorite'), ('entries', 'reveal_date'),
    ('entries', 'pending_approval'),
    ('entries', 'sender_username'), ('entries', 'sender_hidden'),
    ('entries', 'created_at'),
    ('questions', 'id'), ('questions', 'profile_id'),
    ('questions', 'name'), ('questions', 'question'),
    ('questions', 'answer'), ('questions', 'is_anonymous'),
    ('questions', 'is_published'), ('questions', 'answered_at'),
    ('questions', 'sender_username'),
    ('questions', 'created_at'), ('questions', 'updated_at'),
    ('capsules', 'id'), ('capsules', 'profile_id'),
    ('capsules', 'reveal_date'),
    ('capsule_contributions', 'id'),
    ('capsule_contributions', 'capsule_id'),
    ('capsule_contributions', 'name'),
    ('capsule_contributions', 'message'),
    ('capsule_contributions', 'created_at'),
    ('polls', 'id'), ('polls', 'profile_id'),
    ('poll_votes', 'poll_id'), ('poll_votes', 'visitor_id'),
    ('poll_votes', 'option_index'),
    ('reactions', 'entry_id'), ('reactions', 'visitor_id'),
    ('reactions', 'emoji'),
    ('quizzes', 'id'), ('quizzes', 'profile_id'),
    ('quizzes', 'closed'), ('quizzes', 'leaderboard_public'),
    ('quizzes', 'killer_question_id'),
    ('quiz_questions', 'id'), ('quiz_questions', 'quiz_id'),
    ('quiz_questions', 'question'), ('quiz_questions', 'kind'),
    ('quiz_questions', 'options'),
    ('quiz_questions', 'correct_index'),
    ('quiz_questions', 'position'),
    ('quiz_attempts', 'id'), ('quiz_attempts', 'quiz_id'),
    ('quiz_attempts', 'visitor_id'),
    ('quiz_attempts', 'player_name'), ('quiz_attempts', 'score'),
    ('quiz_attempts', 'total'), ('quiz_attempts', 'answers'),
    ('quiz_attempts', 'created_at')
  ) as want(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = want.tbl
      and c.column_name = want.col
  );
  if missing is not null then
    raise exception 'migration 029 missing columns: %', missing;
  end if;
end $$;

-- One helper so every rule below says the same thing.
create or replace function public.wall_visible_to_caller(p_profile_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_profile_id
      and (p.suspended = false
           or public.caller_owns_profile(p.id)
           or public.caller_is_admin())
  );
$$;
revoke all on function public.wall_visible_to_caller(uuid) from public;
grant execute on function public.wall_visible_to_caller(uuid)
  to anon, authenticated;

-- Public views: suspended walls leave every one of them.
create or replace view public.entries_public as
  select e.id, e.profile_id, e.name, e.message, e.color, e.shape,
         e.is_visible, e.is_private, e.is_favorite, e.reveal_date, e.created_at
  from public.entries e
  join public.profiles p on p.id = e.profile_id
  where e.is_visible = true and e.is_private = false
    and (e.reveal_date is null or e.reveal_date <= now())
    and p.suspended = false;

create or replace view public.questions_public as
  select q.id, q.profile_id, q.name, q.question, q.answer,
         q.is_anonymous, q.is_published, q.answered_at, q.created_at, q.updated_at
  from public.questions q
  join public.profiles p on p.id = q.profile_id
  where q.is_published = true
    and p.suspended = false;

create or replace view public.capsule_contributions_public as
  select cc.id, cc.capsule_id, cc.name, cc.created_at,
    case when c.reveal_date <= now() then cc.message else null end as message
  from public.capsule_contributions cc
  join public.capsules c on c.id = cc.capsule_id
  join public.profiles p on p.id = c.profile_id
  where p.suspended = false;

create or replace view public.sealed_entries as
  select e.id, e.profile_id, e.name, e.reveal_date, e.created_at
  from public.entries e
  join public.profiles p on p.id = e.profile_id
  where e.reveal_date is not null and e.reveal_date > now()
    and e.is_visible = true and e.is_private = false
    and p.suspended = false;

grant select on public.entries_public to anon, authenticated;
grant select on public.questions_public to anon, authenticated;
grant select on public.capsule_contributions_public to anon, authenticated;
grant select on public.sealed_entries to anon, authenticated;

-- Direct id reads follow the same rule.
drop policy if exists "read entry ids" on public.entries;
create policy "read entry ids" on public.entries for select using (
  (reveal_date is null or reveal_date <= now()) and (
    (is_visible = true and is_private = false
     and public.wall_visible_to_caller(profile_id))
    or public.caller_owns_profile(profile_id)
    or public.caller_is_admin()
  )
);
drop policy if exists "read question ids" on public.questions;
create policy "read question ids" on public.questions for select using (
  (is_published = true and public.wall_visible_to_caller(profile_id))
  or public.caller_owns_profile(profile_id)
  or public.caller_is_admin()
);

-- Poll, capsule and quiz rows: public only on live walls.
drop policy if exists "polls are public" on public.polls;
create policy "polls are public" on public.polls for select
  using (public.wall_visible_to_caller(profile_id));
drop policy if exists "capsules are public" on public.capsules;
create policy "capsules are public" on public.capsules for select
  using (public.wall_visible_to_caller(profile_id));
drop policy if exists "quizzes are public" on public.quizzes;
create policy "quizzes are public" on public.quizzes for select
  using (public.wall_visible_to_caller(profile_id));

-- Wall reads. Same shapes and sender rules as 010, 018 and
-- 027, plus the suspension rule.
create or replace function public.fetch_wall_entries(p_profile_id uuid)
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
    and public.wall_visible_to_caller(e.profile_id)
    and (e.reveal_date is null or e.reveal_date <= now())
    and (
      (e.is_visible = true and e.is_private = false)
      or public.caller_owns_profile(e.profile_id)
      or public.caller_is_admin()
    )
  order by e.created_at desc;
$$;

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
    and public.wall_visible_to_caller(e.profile_id)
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

create or replace function public.fetch_wall_questions(p_profile_id uuid)
returns table (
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
    and public.wall_visible_to_caller(q.profile_id)
    and (
      q.is_published = true
      or public.caller_owns_profile(q.profile_id)
      or public.caller_is_admin()
    )
  order by q.created_at desc;
$$;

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
    and public.wall_visible_to_caller(q.profile_id)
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

create or replace function public.fetch_wall_counts(p_profile_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.wall_visible_to_caller(p_profile_id)
    then jsonb_build_object('fragments', 0, 'sealed', 0, 'reactions', 0, 'qa', 0)
    else jsonb_build_object(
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
    ) end;
$$;

-- Poll summary, reaction counts and quiz reads follow.
create or replace function public.fetch_poll_summary(
  p_poll_id uuid, p_visitor_id text
) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when exists (
      select 1 from public.polls p
      where p.id = p_poll_id
        and public.wall_visible_to_caller(p.profile_id)
    )
    then jsonb_build_object(
      'counts', coalesce((
        select jsonb_agg(cnt order by idx)
        from (
          select i as idx,
                 (select count(*) from public.poll_votes v
                   where v.poll_id = p_poll_id and v.option_index = i) as cnt
          from generate_series(0, 3) as i
        ) s
      ), '[]'::jsonb),
      'my_vote', (
        select v.option_index from public.poll_votes v
        where v.poll_id = p_poll_id
          and p_visitor_id is not null
          and v.visitor_id = p_visitor_id
        limit 1
      )
    )
    else jsonb_build_object('counts', '[]'::jsonb, 'my_vote', null)
  end;
$$;

create or replace function public.fetch_reactions(p_entry_ids uuid[], p_visitor_id text)
returns table (entry_id uuid, heart bigint, laugh bigint, warm bigint, mine text[])
language sql stable security definer set search_path = public as $$
  select r.entry_id,
         count(*) filter (where r.emoji = 'heart'),
         count(*) filter (where r.emoji = 'laugh'),
         count(*) filter (where r.emoji = 'warm'),
         coalesce(array_agg(r.emoji) filter (where r.visitor_id = p_visitor_id), '{}')
  from public.reactions r
  join public.entries e on e.id = r.entry_id
  where r.entry_id = any(p_entry_ids[1:100])
    and public.wall_visible_to_caller(e.profile_id)
  group by r.entry_id;
$$;

create or replace function public.fetch_quiz_questions(p_quiz_id uuid)
returns table (
  id uuid, quiz_id uuid, question text, kind text,
  options jsonb, correct_index integer, "position" integer
) language sql stable security definer set search_path = public as $$
  select qq.id, qq.quiz_id, qq.question, qq.kind, qq.options,
         case when public.caller_owns_profile(q.profile_id) or public.caller_is_admin()
              then qq.correct_index end,
         qq."position"
  from public.quiz_questions qq
  join public.quizzes q on q.id = qq.quiz_id
  where qq.quiz_id = p_quiz_id
    and public.wall_visible_to_caller(q.profile_id)
  order by qq."position" asc;
$$;

-- Playing a quiz on a suspended wall stops too. Same scoring
-- as 017, plus the suspension check.
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid, p_visitor_id text, p_player_name text, p_answers jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  quiz_row public.quizzes;
  total_q integer;
  score_q integer;
  right_ids jsonb;
  correct_indexes jsonb;
  attempt_row public.quiz_attempts;
begin
  select * into quiz_row from public.quizzes where id = p_quiz_id;
  if not found then raise exception 'quiz not found'; end if;
  if not public.wall_visible_to_caller(quiz_row.profile_id) then
    raise exception 'this quiz is closed';
  end if;
  if quiz_row.closed then raise exception 'this quiz is closed'; end if;
  if p_visitor_id is null or char_length(p_visitor_id) > 64 then
    raise exception 'missing visitor id';
  end if;
  if jsonb_typeof(p_answers) <> 'array' then
    raise exception 'answers must be a list';
  end if;

  select count(*) into total_q from public.quiz_questions where quiz_id = p_quiz_id;
  if total_q = 0 or jsonb_array_length(p_answers) <> total_q then
    raise exception 'answer every question slot';
  end if;

  select
    count(*) filter (where pick = qq.correct_index),
    coalesce(jsonb_agg(qq.id order by qq."position") filter (where pick = qq.correct_index), '[]'::jsonb),
    jsonb_agg(qq.correct_index order by qq."position")
  into score_q, right_ids, correct_indexes
  from (
    select qq.*,
      case when (p_answers ->> ((row_number() over (order by qq."position"))::integer - 1)) ~ '^[0-9]+$'
           then (p_answers ->> ((row_number() over (order by qq."position"))::integer - 1))::integer
      end as pick
    from public.quiz_questions qq
    where qq.quiz_id = p_quiz_id
  ) qq;

  insert into public.quiz_attempts (quiz_id, visitor_id, player_name, score, total, answers)
  values (
    p_quiz_id, p_visitor_id,
    left(coalesce(nullif(trim(p_player_name), ''), 'Anonymous'), 40),
    score_q, total_q, right_ids
  )
  returning * into attempt_row;

  return jsonb_build_object(
    'id', attempt_row.id,
    'quiz_id', attempt_row.quiz_id,
    'visitor_id', attempt_row.visitor_id,
    'player_name', attempt_row.player_name,
    'score', attempt_row.score,
    'total', attempt_row.total,
    'answers', attempt_row.answers,
    'created_at', attempt_row.created_at,
    'correct_indexes', correct_indexes
  );
end; $$;

-- Quiz board summary: same board as 023, suspended walls
-- return the empty board to everyone but owner and admin.
create or replace function public.quiz_summary(p_quiz_id uuid, p_visitor_id text)
returns jsonb language sql stable security definer set search_path = public as $$
  with quiz as (
    select q.*,
           (q.leaderboard_public
            or public.caller_owns_profile(q.profile_id)
            or public.caller_is_admin()) as sees_all
    from public.quizzes q
    where q.id = p_quiz_id
      and public.wall_visible_to_caller(q.profile_id)
  ),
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

commit;
