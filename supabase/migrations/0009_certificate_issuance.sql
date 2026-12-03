-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Server-side certificate issuance
--
-- A certificate used to be insertable straight from the browser, which meant
-- any signed-in learner could mint a certificate for a course they had not
-- finished. Certificates are now issued only by `submit_course_quiz`, which
-- grades the attempt inside the database and issues the certificate only when
-- the attempt passes the published pass mark and every lesson is complete.
--
-- The `certificates_insert_own` policy is therefore dropped. Reading stays
-- public so certificates remain verifiable by anyone holding the code, and
-- admins keep full control.
-- ═══════════════════════════════════════════════════════════════════════════

drop policy if exists "certificates_insert_own" on public.certificates;

-- Administrators may still issue or correct a certificate by hand.
create policy "certificates_admin_insert" on public.certificates
  for insert with check (public.is_admin());

-- ─── A certificate must be backed by a real, passing attempt ──────────────
-- This trigger is the last line of defence. Even if a policy or a service
-- role were misconfigured, the database refuses to store a certificate that
-- no passing graded attempt supports.
create or replace function public.enforce_certificate_evidence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz uuid;
  v_passing_attempt uuid;
begin
  if public.is_admin() then
    return new;
  end if;

  -- Course certificates must be backed by a passing attempt on that course's
  -- assessment.
  if new.course_id is not null then
    select q.id into v_quiz
    from public.quizzes q
    where q.course_id = new.course_id and q.is_published
    limit 1;

    if v_quiz is not null then
      select qa.id into v_passing_attempt
      from public.quiz_attempts qa
      where qa.quiz_id = v_quiz
        and qa.profile_id = new.profile_id
        and qa.passed
      order by qa.submitted_at desc
      limit 1;

      if v_passing_attempt is null then
        raise exception 'A certificate requires a passing graded assessment for this course.'
          using errcode = '42501';
      end if;
    else
      raise exception 'This course has no published assessment, so no certificate can be issued.'
        using errcode = '42501';
    end if;
  end if;

  -- Competition certificates are issued by the competition flow, which runs
  -- server side; keep a check that the competition actually exists.
  if new.course_id is null and new.competition_id is not null then
    if not exists (select 1 from public.competitions c where c.id = new.competition_id) then
      raise exception 'That competition does not exist.'
        using errcode = '23503';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists "certificates_require_evidence" on public.certificates;
create trigger "certificates_require_evidence"
  before insert on public.certificates
  for each row execute function public.enforce_certificate_evidence();

-- The trigger runs as its owner, so it needs to see attempts regardless of
-- the caller's role.
grant execute on function public.enforce_certificate_evidence() to authenticated, anon;

-- ─── Learners may read their own attempts ────────────────────────────────
-- The read policy already exists; this makes the intent explicit for
-- anyone reading the schema later.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'quiz_attempts'
      and policyname = 'quiz_attempts_own_read'
  ) then
    create policy "quiz_attempts_own_read" on public.quiz_attempts
      for select using (profile_id = auth.uid() or public.is_admin());
  end if;
end $$;
