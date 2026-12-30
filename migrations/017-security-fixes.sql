-- 017: security review fixes (30 Dec 2026).
--
-- External review cross-checked against the code. Real issues
-- fixed here: poll_votes still exposed raw visitor ids to any
-- browser (009 locked reactions and quiz attempts, polls were
-- missed), public-insert text had client-only size caps, the
-- reserved-name list in the database had drifted behind the
-- app list, claim_angelic_profile trusted the JWT email
-- without a confirmed address behind it, login_attempts had
-- no column for the caller's address, and the wallpapers
-- bucket accepted any file type including SVG.
--
-- Safe to run more than once. App code works before this
-- runs: poll reads fall back to the old queries until the
-- summary function exists, and login records without the
-- address column until it lands.

begin;

-- ---------------------------------------------------------------
-- 1. Poll votes through a function only, like reactions.
--    Counts and "my vote" come back; raw visitor ids never do.
--    Casting still inserts directly (insert-only grant, poll
--    must be open, visitor id capped), so vote() is unchanged.
-- ---------------------------------------------------------------
alter table public.poll_votes enable row level security;
do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'poll_votes'
  loop
    execute format('drop policy %I on public.poll_votes', pol.policyname);
  end loop;
end $$;
create policy "anyone can vote" on public.poll_votes for insert
  with check (
    char_length(visitor_id) between 1 and 64
    and option_index between 0 and 3
    and exists (
      select 1 from public.polls p
      where p.id = poll_id and p.closed = false
        and (p.expires_at is null or p.expires_at > now())
    )
  );
revoke all on public.poll_votes from anon, authenticated;
grant insert (id, poll_id, visitor_id, option_index)
  on public.poll_votes to anon, authenticated;

create or replace function public.fetch_poll_summary(
  p_poll_id uuid, p_visitor_id text
) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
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
  );
$$;
revoke execute on function public.fetch_poll_summary(uuid, text) from public;
grant execute on function public.fetch_poll_summary(uuid, text)
  to anon, authenticated;

-- ---------------------------------------------------------------
-- 2. Size caps in the database, sized to the client limits,
--    so a direct REST insert cannot store a novel. NOT VALID:
--    enforced on every new or changed row, old rows untouched
--    even if one somehow breaks a cap.
-- ---------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select * from (values
      ('entries', 'entries_name_length',
       'name is null or char_length(name) <= 40'),
      ('entries', 'entries_message_length',
       'char_length(message) between 1 and 3000'),
      ('entries', 'entries_color_length', 'char_length(color) <= 40'),
      ('entries', 'entries_shape_length', 'char_length(shape) <= 40'),
      ('entries', 'entries_sender_username_length',
       'sender_username is null or char_length(sender_username) <= 20'),
      ('questions', 'questions_name_length',
       'name is null or char_length(name) <= 40'),
      ('questions', 'questions_question_length',
       'char_length(question) between 1 and 800'),
      ('questions', 'questions_answer_length',
       'answer is null or char_length(answer) <= 2000'),
      ('questions', 'questions_sender_username_length',
       'sender_username is null or char_length(sender_username) <= 20'),
      ('reports', 'reports_reason_length',
       'reason is null or char_length(reason) <= 500'),
      ('capsules', 'capsules_title_length',
       'char_length(title) between 1 and 80'),
      ('capsule_contributions', 'capsule_contributions_name_length',
       'name is null or char_length(name) <= 40'),
      ('capsule_contributions', 'capsule_contributions_message_length',
       'char_length(message) between 1 and 3000'),
      ('capsule_contributions', 'capsule_contributions_sender_length',
       'sender_username is null or char_length(sender_username) <= 20'),
      ('polls', 'polls_question_length',
       'char_length(question) between 1 and 200'),
      ('poll_votes', 'poll_votes_visitor_length',
       'char_length(visitor_id) between 1 and 64'),
      ('poll_votes', 'poll_votes_option_range',
       'option_index between 0 and 3'),
      ('reactions', 'reactions_visitor_length',
       'char_length(visitor_id) between 1 and 64'),
      ('fragment_replies', 'fragment_replies_reply_length',
       'char_length(reply) between 1 and 1000'),
      ('collections', 'collections_name_length',
       'char_length(name) between 1 and 40'),
      ('letters', 'letters_letter_length',
       'char_length(letter) between 1 and 5000'),
      ('quizzes', 'quizzes_title_length',
       'char_length(title) between 1 and 80'),
      ('quiz_questions', 'quiz_questions_question_length',
       'char_length(question) between 1 and 200'),
      ('quiz_attempts', 'quiz_attempts_visitor_length',
       'char_length(visitor_id) between 1 and 64'),
      ('quiz_attempts', 'quiz_attempts_player_length',
       'char_length(player_name) <= 40')
    ) as t(tbl, con, expr)
  loop
    execute format('alter table public.%I drop constraint if exists %I',
                   c.tbl, c.con);
    execute format(
      'alter table public.%I add constraint %I check (%s) not valid',
      c.tbl, c.con, c.expr);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- 3. Reserved names: database list back in step with the app
--    list in src/lib/platform.ts (privacy, terms, faq added
--    when those pages landed, database never heard).
-- ---------------------------------------------------------------
alter table public.profiles
  drop constraint if exists profiles_username_not_reserved;
alter table public.profiles add constraint profiles_username_not_reserved
  check (username not in (
    'owner','admin','administrator','moderator','mod','staff','root',
    'webmaster','contact','info','system','support','fragments','login',
    'logout','signup','privacy','terms','faq','signin','gate',
    'heavenly-gate','api','app','www','mail','help','about','index',
    'home','settings','platform','official','team','beta','test','null',
    'undefined','facebook','instagram','twitter','tiktok','youtube',
    'snapchat','whatsapp','telegram','linkedin','pinterest','spotify',
    'twitch','discord','reddit','threads','meta','google','apple',
    'netflix'
  )) not valid;

-- ---------------------------------------------------------------
-- 4. Claiming the seeded owner wall now needs the confirmed
--    address on the auth record itself, not just an email
--    string riding in the token. The wall is long claimed, so
--    in practice this function is a no-op either way; it stays
--    correct if the row is ever unlinked.
-- ---------------------------------------------------------------
create or replace function public.claim_angelic_profile()
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email = 'visionbyangelic@gmail.com'
      and u.email_confirmed_at is not null
  ) then
    update public.profiles set auth_user_id = auth.uid()
    where username = 'angelic' and auth_user_id is null;
  end if;
end; $$;

-- ---------------------------------------------------------------
-- 5. Login throttle by caller address as well as name, so
--    five bad passwords from a stranger cannot lock the owner
--    out of name sign-in. /api/login fills this in.
-- ---------------------------------------------------------------
alter table public.login_attempts
  add column if not exists ip text;
create index if not exists login_attempts_ip_idx
  on public.login_attempts (ip, created_at desc);

-- ---------------------------------------------------------------
-- 6. Wallpapers bucket: pictures only, no SVG (a public SVG
--    opened directly runs its script), 10 MB ceiling matching
--    the client. Uploads already shrink to JPG/PNG; GIF and
--    WebP stay allowed for small files sent as they are.
-- ---------------------------------------------------------------
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif'
    ]
where id = 'wallpapers';

-- ---------------------------------------------------------------
-- 7. Quiz answers: a non-numeric pick counts as skipped
--    instead of throwing a cast error at the caller.
-- ---------------------------------------------------------------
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

commit;
