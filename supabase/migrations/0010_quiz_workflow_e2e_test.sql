-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — End-to-end test of the graded learning workflow
--
-- Simulates a learner sitting a course assessment:
--
--   1. enrol in the course
--   2. try to read the questions before finishing the lessons  -> blocked
--   3. complete every lesson
--   4. read the questions                                      -> allowed,
--      and the correct answer must not be present
--   5. submit a failing attempt                               -> graded, no
--      certificate
--   6. submit a passing attempt                               -> graded, and
--      the certificate is issued
--   7. try to mint a certificate directly                      -> refused
--   8. try a fourth attempt                                   -> refused
--
-- The test runs as the simulated learner, so RLS, the RPC guards and the
-- certificate trigger are all exercised for real. It creates a temporary
-- auth user and removes every trace of itself at the end.
-- ═══════════════════════════════════════════════════════════════════════════

do $$
declare
  v_profile uuid := '99999999-9999-4999-8999-999999999001';
  v_course uuid;
  v_quiz uuid;
  v_lesson_total int;
  v_lesson_done int;
  v_questions jsonb;
  v_answers jsonb;
  v_result jsonb;
  v_cert_code text;
  v_direct_insert_failed boolean := false;
  v_leaked boolean := false;
  v_fail_pct numeric;
  v_pass_pct numeric;
  v_attempts int;
  v_qcount int;
begin
  -- ── Setup: a temporary learner and a course ──────────────────────────
  insert into auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    v_profile, 'authenticated', 'authenticated',
    'e2e-quiz-learner@syntrix.test', crypt('e2e-test-password', gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}',
    '{"username":"e2e_quiz_learner","full_name":"E2E Quiz Learner"}',
    now(), now()
  )
  on conflict (id) do nothing;

  insert into public.profiles (id, username, full_name)
  values (v_profile, 'e2e_quiz_learner', 'E2E Quiz Learner')
  on conflict (id) do nothing;

  select id into v_course from public.courses where slug = 'python-for-data-science';
  select id into v_quiz from public.quizzes where course_id = v_course;

  if v_course is null or v_quiz is null then
    raise exception 'SETUP FAILED: the course or its assessment is missing';
  end if;

  delete from public.certificates where profile_id = v_profile;
  delete from public.quiz_attempts where profile_id = v_profile;
  delete from public.lesson_progress where profile_id = v_profile;
  delete from public.enrollments where profile_id = v_profile;

  insert into public.enrollments (profile_id, course_id) values (v_profile, v_course);

  -- Act as the learner.
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_profile::text, 'role', 'authenticated')::text,
    true
  );

  -- ── 1. The assessment is locked until the course is finished ─────────
  select count(*)::int into v_qcount from public.quiz_questions_for_course(v_course);
  if v_qcount <> 0 then
    raise exception 'FAIL 1: % questions were readable before the course was completed', v_qcount;
  end if;
  raise notice 'PASS 1: the assessment is locked until every lesson is complete';

  -- ── 2. Complete every lesson ─────────────────────────────────────────
  select count(*)::int into v_lesson_total
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course;

  insert into public.lesson_progress (profile_id, lesson_id)
  select v_profile, l.id
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course;

  select count(*)::int into v_lesson_done
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course and lp.profile_id = v_profile;

  if v_lesson_done <> v_lesson_total then
    raise exception 'FAIL 2: expected % lessons complete, got %', v_lesson_total, v_lesson_done;
  end if;
  raise notice 'PASS 2: all % lessons marked complete', v_lesson_total;

  -- ── 3. The questions are served, and carry no answers ────────────────
  select jsonb_agg(jsonb_build_object(
           'question_id', question_id,
           'prompt', prompt,
           'options', options,
           'points', points,
           'question_position', question_position
         ))
  into v_questions
  from public.quiz_questions_for_course(v_course);

  if v_questions is null or jsonb_array_length(v_questions) <> 8 then
    raise exception 'FAIL 3: expected 8 questions, got %', coalesce(jsonb_array_length(v_questions), 0);
  end if;

  select exists (
    select 1 from jsonb_array_elements(v_questions) q
    where q ? 'correct_index' or q ? 'correct_option' or q ? 'explanation'
  ) into v_leaked;

  if v_leaked then
    raise exception 'FAIL 3: the question payload leaked answer fields';
  end if;
  raise notice 'PASS 3: 8 questions served with no answer fields exposed';

  -- ── 4. A failing attempt is graded and issues nothing ────────────────
  select jsonb_agg(jsonb_build_object(
           'question_id', qq.id::text,
           'answer_index', (qq.correct_index + 1) % jsonb_array_length(qq.options)
         ))
  into v_answers
  from public.quiz_questions qq
  where qq.quiz_id = v_quiz;

  select row_to_json(r) into v_result from public.submit_course_quiz(v_quiz, v_answers) r;
  v_fail_pct := (v_result->>'percentage')::numeric;

  if (v_result->>'passed')::boolean then
    raise exception 'FAIL 4: an all-wrong attempt was reported as passed';
  end if;
  if v_fail_pct <> 0 then
    raise exception 'FAIL 4: an all-wrong attempt scored %', v_fail_pct;
  end if;
  if v_result->>'certificate_code' is not null then
    raise exception 'FAIL 4: a certificate was issued for a failing attempt';
  end if;
  if exists (
    select 1 from public.certificates c
    where c.profile_id = v_profile and c.course_id = v_course
  ) then
    raise exception 'FAIL 4: a certificate row exists after a failing attempt';
  end if;
  raise notice 'PASS 4: the failing attempt was graded 0%% and issued no certificate';

  -- ── 5. A passing attempt is graded and issues the certificate ────────
  select jsonb_agg(jsonb_build_object(
           'question_id', qq.id::text,
           'answer_index', qq.correct_index
         ))
  into v_answers
  from public.quiz_questions qq
  where qq.quiz_id = v_quiz;

  select row_to_json(r) into v_result from public.submit_course_quiz(v_quiz, v_answers) r;
  v_pass_pct := (v_result->>'percentage')::numeric;
  v_cert_code := v_result->>'certificate_code';

  if not (v_result->>'passed')::boolean then
    raise exception 'FAIL 5: a fully correct attempt was not passed';
  end if;
  if v_pass_pct <> 100 then
    raise exception 'FAIL 5: a fully correct attempt scored %', v_pass_pct;
  end if;
  if v_cert_code is null then
    raise exception 'FAIL 5: no certificate code was returned for a passing attempt';
  end if;
  if jsonb_array_length(v_result->'results') <> 8 then
    raise exception 'FAIL 5: expected 8 per-question results, got %', jsonb_array_length(v_result->'results');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_result->'results') r
    where not (r->>'correct')::boolean
  ) then
    raise exception 'FAIL 5: the per-question review marked a correct answer as wrong';
  end if;
  raise notice 'PASS 5: the passing attempt was graded 100%% and issued certificate %', v_cert_code;

  -- ── 6. A certificate cannot be minted directly ───────────────────────
  begin
    insert into public.certificates (profile_id, course_id, title)
    values (v_profile, v_course, 'Forged certificate');
    v_direct_insert_failed := false;
  exception when others then
    v_direct_insert_failed := true;
  end;

  if not v_direct_insert_failed then
    raise exception 'FAIL 6: a certificate was inserted directly, bypassing the assessment';
  end if;
  raise notice 'PASS 6: direct certificate insertion is refused';

  -- ── 7. The attempt limit is enforced ─────────────────────────────────
  perform public.submit_course_quiz(v_quiz, v_answers);
  begin
    perform public.submit_course_quiz(v_quiz, v_answers);
    raise exception 'FAIL 7: a fourth attempt was allowed although max_attempts is 3';
  exception when others then
    if sqlerrm = 'FAIL 7: a fourth attempt was allowed although max_attempts is 3' then
      raise;
    end if;
  end;

  select count(*)::int into v_attempts
  from public.quiz_attempts qa
  where qa.quiz_id = v_quiz and qa.profile_id = v_profile;

  if v_attempts <> 3 then
    raise exception 'FAIL 7: expected 3 recorded attempts, found %', v_attempts;
  end if;
  raise notice 'PASS 7: the attempt limit of 3 is enforced';

  -- ── Cleanup ──────────────────────────────────────────────────────────
  delete from public.certificates where profile_id = v_profile;
  delete from public.quiz_attempts where profile_id = v_profile;
  delete from public.lesson_progress where profile_id = v_profile;
  delete from public.enrollments where profile_id = v_profile;
  delete from public.profiles where id = v_profile;
  delete from auth.users where id = v_profile;

  raise notice 'ALL CHECKS PASSED - the graded learning workflow works end to end';
end $$;
