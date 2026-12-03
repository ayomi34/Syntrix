-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Graded course assessments (quizzes)
-- ═══════════════════════════════════════════════════════════════════════════
-- The learning flow becomes:
--
--     Course → Modules → Lessons → Graded final assessment → Certificate
--
-- Two rules make this trustworthy:
--
--   1. A certificate is never issued by the browser. It is issued by the
--      `submit_course_quiz` function, and only when the attempt is graded
--      server side and passes the published pass mark.
--   2. The correct answers never reach the browser. `quiz_questions` has no
--      client read policy at all; questions are served by the
--      `quiz_questions_for_course` function, which deliberately omits
--      `correct_index`, and grading happens inside the database.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Quizzes ──────────────────────────────────────────────────────────────
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null unique references public.courses (id) on delete cascade,
  title text not null,
  instructions text,
  pass_pct integer not null default 70 check (pass_pct between 1 and 100),
  max_attempts integer not null default 3 check (max_attempts > 0),
  time_limit_minutes integer check (time_limit_minutes is null or time_limit_minutes > 0),
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index quizzes_course_idx on public.quizzes (course_id);

-- ─── Questions ────────────────────────────────────────────────────────────
create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  correct_index integer not null check (correct_index >= 0),
  explanation text,
  points integer not null default 1 check (points > 0),
  position integer not null default 0
);

create index quiz_questions_quiz_idx on public.quiz_questions (quiz_id, position);

-- ─── Attempts ─────────────────────────────────────────────────────────────
create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  score numeric not null default 0,
  total_points numeric not null default 0,
  percentage numeric not null default 0,
  passed boolean not null default false,
  answers jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);

create index quiz_attempts_profile_idx on public.quiz_attempts (profile_id, quiz_id);
create index quiz_attempts_course_idx on public.quiz_attempts (course_id, profile_id);

-- ─── Row level security ───────────────────────────────────────────────────
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;

-- Quiz metadata (title, pass mark, attempt limit) is public so the course
-- page can describe the assessment before anyone enrols.
create policy "quizzes_read" on public.quizzes
  for select using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.is_published or public.is_admin())
    )
  );
create policy "quizzes_admin_write" on public.quizzes
  for all using (public.is_admin()) with check (public.is_admin());

-- NOTE: there is deliberately no client read policy on `quiz_questions`.
-- The correct answer must never be shipped to the browser, so questions are
-- served through `quiz_questions_for_course`, which omits `correct_index`.
create policy "quiz_questions_admin_write" on public.quiz_questions
  for all using (public.is_admin()) with check (public.is_admin());

-- Attempts are private to the learner who made them. Rows are written only
-- by `submit_course_quiz` (security definer), never directly by a client.
create policy "quiz_attempts_own_read" on public.quiz_attempts
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "quiz_attempts_admin_write" on public.quiz_attempts
  for all using (public.is_admin()) with check (public.is_admin());

-- ─── Serve the questions (without the answers) ────────────────────────────
-- Only a learner who has completed every lesson of the course may read the
-- question set, so answers cannot be harvested before the course is done.
create or replace function public.quiz_questions_for_course(target_course uuid)
returns table (
  quiz_id uuid,
  question_id uuid,
  prompt text,
  options jsonb,
  points integer,
  question_position integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    q.id,
    qq.id,
    qq.prompt,
    qq.options,
    qq.points,
    qq.position
  from public.quizzes q
  join public.quiz_questions qq on qq.quiz_id = q.id
  where q.course_id = target_course
    and q.is_published
    and exists (
      select 1 from public.courses c
      where c.id = q.course_id and (c.is_published or public.is_admin())
    )
    and (
      public.is_admin()
      or (
        -- Every lesson of the course is complete.
        (select count(*)
         from public.lessons l
         join public.modules m on m.id = l.module_id
         where m.course_id = q.course_id)
        =
        (select count(*)
         from public.lesson_progress lp
         join public.lessons l on l.id = lp.lesson_id
         join public.modules m on m.id = l.module_id
         where m.course_id = q.course_id and lp.profile_id = auth.uid())
      )
    )
  order by qq.position asc, qq.id asc;
$$;

grant execute on function public.quiz_questions_for_course(uuid) to anon, authenticated;

-- ─── Grade an attempt and issue the certificate ───────────────────────────
-- Grades the submitted answers against the stored answers, records the
-- attempt, and — only when the attempt passes — issues the verifiable
-- certificate. Everything happens in one transaction.
create or replace function public.submit_course_quiz(
  target_quiz uuid,
  submitted jsonb
)
returns table (
  attempt_id uuid,
  score numeric,
  total_points numeric,
  percentage numeric,
  passed boolean,
  pass_pct integer,
  attempts_used integer,
  attempts_remaining integer,
  certificate_code text,
  results jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile uuid := auth.uid();
  v_quiz public.quizzes%rowtype;
  v_course_title text;
  v_lesson_total integer;
  v_lesson_done integer;
  v_attempts integer;
  v_max_attempts integer;
  v_score numeric := 0;
  v_total numeric := 0;
  v_pct numeric := 0;
  v_passed boolean := false;
  v_results jsonb := '[]'::jsonb;
  v_attempt_id uuid;
  v_cert_code text;
begin
  if v_profile is null then
    raise exception 'You must be signed in to sit an assessment.'
      using errcode = '42501';
  end if;

  select * into v_quiz from public.quizzes q where q.id = target_quiz;
  if not found or not v_quiz.is_published then
    raise exception 'That assessment does not exist.'
      using errcode = 'P0002';
  end if;

  select c.title into v_course_title from public.courses c where c.id = v_quiz.course_id;

  -- The assessment unlocks only once the whole course is complete.
  select count(*) into v_lesson_total
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id;

  select count(*) into v_lesson_done
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id and lp.profile_id = v_profile;

  if v_lesson_total = 0 or v_lesson_done < v_lesson_total then
    raise exception 'Complete all % lessons before sitting the final assessment.',
      v_lesson_total using errcode = 'P0001';
  end if;

  select count(*) into v_attempts
  from public.quiz_attempts qa
  where qa.quiz_id = target_quiz and qa.profile_id = v_profile;

  v_max_attempts := v_quiz.max_attempts;
  if v_attempts >= v_max_attempts then
    raise exception 'You have used all % attempts for this assessment.', v_max_attempts
      using errcode = 'P0001';
  end if;

  -- Grade. `submitted` is an array of { question_id, answer_index }.
  select
    coalesce(sum(case when s.answer_index = qq.correct_index then qq.points else 0 end), 0),
    coalesce(sum(qq.points), 0)
  into v_score, v_total
  from public.quiz_questions qq
  left join lateral (
    select case
      when e->>'answer_index' ~ '^[0-9]+$'
        then (e->>'answer_index')::int
      else null
    end as answer_index
    from jsonb_array_elements(coalesce(submitted, '[]'::jsonb)) e
    where (e->>'question_id') = qq.id::text
    limit 1
  ) s on true
  where qq.quiz_id = target_quiz;

  v_pct := case when v_total > 0 then round((v_score / v_total) * 100, 2) else 0 end;
  v_passed := v_pct >= v_quiz.pass_pct;

  -- Per-question review for the learner.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', qq.id,
        'prompt', qq.prompt,
        'correct_index', qq.correct_index,
        'correct_option', qq.options -> qq.correct_index,
        'your_index', s.answer_index,
        'your_option', case
          when s.answer_index is null then null
          else qq.options -> s.answer_index
        end,
        'correct', coalesce(s.answer_index = qq.correct_index, false),
        'points', qq.points,
        'points_awarded', case
          when s.answer_index = qq.correct_index then qq.points
          else 0
        end,
        'explanation', qq.explanation
      )
      order by qq.position asc
    ),
    '[]'::jsonb
  )
  into v_results
  from public.quiz_questions qq
  left join lateral (
    select case
      when e->>'answer_index' ~ '^[0-9]+$'
        then (e->>'answer_index')::int
      else null
    end as answer_index
    from jsonb_array_elements(coalesce(submitted, '[]'::jsonb)) e
    where (e->>'question_id') = qq.id::text
    limit 1
  ) s on true
  where qq.quiz_id = target_quiz;

  insert into public.quiz_attempts (
    quiz_id, course_id, profile_id, score, total_points, percentage, passed, answers
  )
  values (
    target_quiz, v_quiz.course_id, v_profile, v_score, v_total, v_pct, v_passed,
    coalesce(submitted, '[]'::jsonb)
  )
  returning id into v_attempt_id;

  -- The certificate is issued here and only here: after a passing, graded
  -- attempt. It is never created by the browser.
  if v_passed then
    select c.code into v_cert_code
    from public.certificates c
    where c.profile_id = v_profile and c.course_id = v_quiz.course_id
    order by c.issued_at desc
    limit 1;

    if v_cert_code is null then
      insert into public.certificates (profile_id, course_id, title)
      values (
        v_profile,
        v_quiz.course_id,
        'SYNTRIX Certificate of Completion — ' || coalesce(v_course_title, 'Course')
      )
      returning code into v_cert_code;
    end if;
  end if;

  return query
  select
    v_attempt_id,
    v_score,
    v_total,
    v_pct,
    v_passed,
    v_quiz.pass_pct,
    v_attempts + 1,
    greatest(v_max_attempts - (v_attempts + 1), 0),
    v_cert_code,
    v_results;
end;
$$;

grant execute on function public.submit_course_quiz(uuid, jsonb) to authenticated;
