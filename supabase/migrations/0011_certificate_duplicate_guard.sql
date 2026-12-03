-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — One certificate per course
--
-- `submit_course_quiz` looks for an existing certificate before it issues a
-- new one, so a second insert for the same course could only ever be a
-- duplicate. This closes that door in the database itself: the evidence
-- trigger now refuses a second course certificate for the same learner, even
-- if it is backed by a genuine passing attempt.
--
-- The whole trigger function is replaced so this file stays replayable on its
-- own and produces exactly the same database state as the live migration.
--
-- Note: this migration is already applied to the live project under the name
-- `certificate_duplicate_guard`. It is kept here so that replaying the
-- migrations folder from 0001 produces exactly the live schema.
-- ═══════════════════════════════════════════════════════════════════════════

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

    if v_quiz is null then
      raise exception 'This course has no published assessment, so no certificate can be issued.'
        using errcode = '42501';
    end if;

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

    -- One certificate per course. The issuing function looks for an existing
    -- row first, so a second insert would only ever be a duplicate.
    if exists (
      select 1 from public.certificates c
      where c.profile_id = new.profile_id and c.course_id = new.course_id
    ) then
      raise exception 'A certificate for this course has already been issued.'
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

grant execute on function public.enforce_certificate_evidence() to authenticated, anon;
