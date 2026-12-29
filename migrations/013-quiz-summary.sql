-- 013: the quiz board, counted in the database (29 Dec 2026).
--
-- A popular quiz made every visitor download every play just to
-- see the top ten and "N people have played". This adds one
-- function, quiz_summary, that returns the board and the counts
-- in a single small answer:
--
--   leaderboard  the top ten, ranked exactly as the app ranked
--                them in the browser: best score, then fewest
--                tries to reach it, then the killer question,
--                then whoever got there first.
--   total_plays  plays the caller is allowed to count.
--   players      distinct players among those plays.
--   my_plays / my_best / my_tries
--                this browser's own record.
--
-- Visibility is the same rule fetch_quiz_attempts has enforced
-- since 009, unchanged: the owner and admins see everyone, a
-- public board shows everyone, and on a private board a visitor
-- only ever counts their own plays. Other players' visitor ids
-- come back hashed, the same as before. Nothing new is exposed;
-- the same answer simply arrives without the raw rows.
--
-- Poll votes needed no migration: votes are public to read, so
-- the app now asks the database for a head count per option
-- instead of downloading every vote.
--
-- Safe to run more than once. The app works before this runs:
-- fetchQuizSummary falls back to downloading the attempts and
-- counting in the browser, exactly as it always did, so deploy
-- order is not fragile. The gate still downloads every attempt
-- on purpose, because it lists every score for the owner.

begin;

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
      case when public.caller_owns_profile(q.profile_id)
                or public.caller_is_admin()
                or b.visitor_id = p_visitor_id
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
