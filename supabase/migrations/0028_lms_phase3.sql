-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Phase 3: Advanced Learning Management System
-- Migration 0028
--
-- Transforms the Phase 1 learning centre (admin-authored courses, single-
-- choice final assessments, basic enrolment/progress) into a full LMS:
--
--   * Instructor identity and ownership on courses (`instructor_id`), a new
--     `instructor` profile role, and instructor-scoped RLS on courses,
--     modules, lessons, quizzes, questions, exercises and reviews.
--   * Course catalogue fields: thumbnail, learning objectives, tags,
--     visibility (public / unlisted / private), estimated duration,
--     enrolment count and rating aggregates (system-maintained).
--   * Lesson types: video, text, PDF, dataset, coding, quiz, external and
--     mixed, with file attachments in the new private `course-materials`
--     storage bucket and free-preview flags.
--   * Enrolment lifecycle: active / withdrawn status, last-accessed tracking
--     and last-lesson resume pointer, all maintained by database triggers so
--     progress is server-authoritative and survives logout.
--   * Lesson progress now distinguishes "accessed" from "completed"
--     (`completed_at` nullable, `last_accessed_at` always set). Every
--     completion counter in the grading functions filters on
--     `completed_at is not null`.
--   * Multi-type assessment engine: single choice, multiple choice (exact
--     set match), true/false and short answer (normalised text match),
--     graded inside `submit_course_quiz`. The correct answers are still
--     never readable by learners: there is no SELECT policy on
--     `quiz_questions` and questions are served only through
--     `quiz_questions_for_course`.
--   * Course reviews and ratings with moderation (hide) and system-
--     maintained average/count aggregates.
--   * Coding exercises with server-side test cases and an immutable
--     submission record. Execution itself runs in the separate sandboxed
--     Python service (`python/evaluation-service`, `/run`); the database
--     only stores exercises, test cases and graded submissions.
--   * Certificate lifecycle: active / revoked status for the public
--     verification page. Issuance rules are unchanged (passing graded
--     attempt only, enforced by `enforce_certificate_evidence`).
--   * Learning notifications emitted by triggers and by the grading
--     function: enrolment, new lesson published, course completion,
--     assessment result, certificate issued, new review.
--   * Safeguards: a course with enrolment records cannot be deleted
--     (unpublish instead); catalogue counters cannot be written by clients.
--
-- Reversibility: every change is additive except the documented constraint
-- relaxations (profile role list, quiz question checks, lesson_progress
-- nullability). Rolling back means dropping the three new tables, the new
-- columns, the new bucket and restoring the previous policies/functions
-- from migrations 0002/0007/0013/0014. No existing row is rewritten except
-- backfills that only fill new columns from existing data.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Instructor role ────────────────────────────────────────────────────

alter table public.profiles
  drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (
    role in ('user','instructor','competition_organiser','dataset_moderator',
             'community_moderator','admin','super_admin')
  );

-- `set_user_role` validates against a hardcoded list; teach it the new role.
create or replace function public.set_user_role(target uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
  v_target_role text;
  v_allowed text[] := array[
    'user', 'instructor', 'competition_organiser', 'dataset_moderator',
    'community_moderator', 'admin', 'super_admin'
  ];
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to change roles.' using errcode = '42501';
  end if;

  select role into v_actor_role from public.profiles where id = auth.uid();
  if v_actor_role is null or v_actor_role not in ('admin', 'super_admin') then
    raise exception 'Only administrators can change roles.' using errcode = '42501';
  end if;

  if new_role is null or not (new_role = any(v_allowed)) then
    raise exception 'Unknown role "%".', coalesce(new_role, '') using errcode = '22023';
  end if;

  if target is null or target = auth.uid() then
    raise exception 'You cannot change your own role.' using errcode = '42501';
  end if;

  select role into v_target_role from public.profiles where id = target;
  if v_target_role is null then
    raise exception 'That member does not exist.' using errcode = 'P0002';
  end if;

  if v_actor_role <> 'super_admin'
     and (new_role = 'super_admin' or v_target_role = 'super_admin') then
    raise exception 'Only a Super Administrator can grant or revoke the Super Administrator role.'
      using errcode = '42501';
  end if;

  update public.profiles set role = new_role where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'admin.role_change',
    'profile',
    target::text,
    jsonb_build_object('from', v_target_role, 'to', new_role)
  );
end;
$$;

revoke execute on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;

-- ─── 2. Course ownership helper ────────────────────────────────────────────
-- SECURITY DEFINER so RLS policies on courses/modules/lessons can ask "does
-- the caller instruct this course?" without recursing into the same policy.

create or replace function public.is_course_instructor(target_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.courses c
    where c.id = target_course
      and (c.instructor_id = auth.uid() or public.is_admin())
  );
$$;

grant execute on function public.is_course_instructor(uuid) to anon, authenticated;

-- ─── 3. Courses: catalogue and ownership columns ───────────────────────────

alter table public.courses
  add column if not exists instructor_id uuid references public.profiles (id) on delete set null,
  add column if not exists thumbnail_url text,
  add column if not exists learning_objectives text[] not null default '{}',
  add column if not exists tags text[] not null default '{}',
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public','unlisted','private')),
  add column if not exists estimated_minutes integer
    check (estimated_minutes is null or estimated_minutes > 0),
  add column if not exists enrollment_count integer not null default 0
    check (enrollment_count >= 0),
  add column if not exists average_rating numeric(3, 2) not null default 0
    check (average_rating >= 0 and average_rating <= 5),
  add column if not exists rating_count integer not null default 0
    check (rating_count >= 0),
  add column if not exists lesson_count integer not null default 0
    check (lesson_count >= 0),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists courses_instructor_idx on public.courses (instructor_id);
create index if not exists courses_category_idx on public.courses (category);
create index if not exists courses_level_idx on public.courses (level);
create index if not exists courses_visibility_idx on public.courses (visibility);

drop trigger if exists courses_updated_at on public.courses;
create trigger courses_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

-- Backfill new columns from existing data. Seeded courses belong to the
-- SYNTRIX learning team (instructor_id stays null; only admins manage them).
update public.courses
   set estimated_minutes = greatest(round(duration_hours * 60)::integer, 1)
 where estimated_minutes is null;
update public.courses
   set tags = array[category]
 where tags = '{}';

-- ─── 4. Lessons: types, media and attachments ──────────────────────────────

alter table public.lessons
  add column if not exists lesson_type text not null default 'text'
    check (lesson_type in ('video','text','pdf','dataset','coding','quiz','external','mixed')),
  add column if not exists description text,
  add column if not exists video_url text,
  add column if not exists external_url text,
  add column if not exists file_path text,
  add column if not exists file_name text,
  add column if not exists file_size bigint check (file_size is null or file_size >= 0),
  add column if not exists file_mime text,
  add column if not exists is_free_preview boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists lessons_updated_at on public.lessons;
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

-- ─── 5. Enrolments: lifecycle and resume tracking ──────────────────────────

alter table public.enrollments
  add column if not exists status text not null default 'active'
    check (status in ('active','withdrawn')),
  add column if not exists last_accessed_at timestamptz,
  add column if not exists last_lesson_id uuid references public.lessons (id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists enrollments_course_idx on public.enrollments (course_id);
create index if not exists enrollments_status_idx on public.enrollments (status);

drop trigger if exists enrollments_updated_at on public.enrollments;
create trigger enrollments_updated_at before update on public.enrollments
  for each row execute function public.set_updated_at();

-- ─── 6. Lesson progress: accessed vs completed ─────────────────────────────
-- `completed_at` becomes nullable: a row with completed_at null means the
-- learner opened the lesson but has not finished it. `last_accessed_at`
-- records the most recent open. Existing rows are all completions.

alter table public.lesson_progress
  add column if not exists last_accessed_at timestamptz not null default now();

alter table public.lesson_progress
  alter column completed_at drop not null;

update public.lesson_progress
   set last_accessed_at = completed_at
 where last_accessed_at is null;

create index if not exists lesson_progress_profile_idx
  on public.lesson_progress (profile_id, last_accessed_at desc);

-- ─── 7. Certificates: lifecycle status ─────────────────────────────────────

alter table public.certificates
  add column if not exists status text not null default 'active'
    check (status in ('active','revoked')),
  add column if not exists revoked_at timestamptz;

-- ─── 8. Quiz questions: four question types ────────────────────────────────
-- single_choice / true_false: `correct_index` is the answer.
-- multiple_choice: `correct_indices` holds every correct option; grading
--   requires the exact set (no partial credit, so the rule is teachable).
-- short_answer: `expected_answer` is compared after trimming and
--   lower-casing; `options` is empty and `correct_index` is -1.

alter table public.quiz_questions
  add column if not exists question_type text not null default 'single_choice'
    check (question_type in ('single_choice','multiple_choice','true_false','short_answer')),
  add column if not exists correct_indices integer[],
  add column if not exists expected_answer text;

alter table public.quiz_questions
  drop constraint if exists quiz_questions_correct_index_check;
alter table public.quiz_questions
  add constraint quiz_questions_correct_index_check check (correct_index >= -1);

alter table public.quiz_questions
  drop constraint if exists quiz_questions_options_check;
alter table public.quiz_questions
  add constraint quiz_questions_options_check check (
    jsonb_typeof(options) = 'array'
    and (
      (question_type = 'short_answer' and jsonb_array_length(options) = 0)
      or (question_type <> 'short_answer' and jsonb_array_length(options) >= 2)
    )
  );

alter table public.quiz_questions
  drop constraint if exists quiz_questions_answer_shape_check;
alter table public.quiz_questions
  add constraint quiz_questions_answer_shape_check check (
    (question_type in ('single_choice','true_false') and correct_index >= 0)
    or (question_type = 'multiple_choice'
        and correct_indices is not null
        and coalesce(array_length(correct_indices, 1), 0) >= 1)
    or (question_type = 'short_answer'
        and expected_answer is not null
        and char_length(btrim(expected_answer)) > 0)
  );

-- ─── 9. Course reviews ─────────────────────────────────────────────────────

create table if not exists public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  title text,
  body text check (body is null or char_length(btrim(body)) >= 10),
  is_published boolean not null default true,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, course_id)
);

create index if not exists course_reviews_course_idx
  on public.course_reviews (course_id, created_at desc);
create index if not exists course_reviews_profile_idx
  on public.course_reviews (profile_id);

drop trigger if exists course_reviews_updated_at on public.course_reviews;
create trigger course_reviews_updated_at before update on public.course_reviews
  for each row execute function public.set_updated_at();

-- ─── 10. Coding exercises and submissions ──────────────────────────────────
-- An exercise is a prompt plus server-side test cases. Each test case is
-- { setup_code, expected, description }: the evaluator runs
-- setup_code + student code in the sandboxed Python service and compares
-- str(result) with `expected` (normalised). Submissions are immutable.

create table if not exists public.coding_exercises (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses (id) on delete cascade,
  lesson_id uuid references public.lessons (id) on delete cascade,
  title text not null,
  instructions text not null,
  starter_code text not null default '',
  -- The reference solution is never readable by learners: column privileges
  -- below revoke it from `anon`/`authenticated`.
  solution_code text,
  test_cases jsonb not null default '[]'::jsonb
    check (jsonb_typeof(test_cases) = 'array'),
  difficulty text not null default 'beginner'
    check (difficulty in ('beginner','intermediate','advanced')),
  points integer not null default 10 check (points between 1 and 100),
  position integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (course_id is not null or lesson_id is not null)
);

create index if not exists coding_exercises_course_idx
  on public.coding_exercises (course_id, position);
create index if not exists coding_exercises_lesson_idx
  on public.coding_exercises (lesson_id);

drop trigger if exists coding_exercises_updated_at on public.coding_exercises;
create trigger coding_exercises_updated_at before update on public.coding_exercises
  for each row execute function public.set_updated_at();

create table if not exists public.coding_submissions (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.coding_exercises (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code text not null,
  passed boolean not null default false,
  passed_tests integer not null default 0,
  total_tests integer not null default 0,
  test_results jsonb not null default '[]'::jsonb,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists coding_submissions_profile_idx
  on public.coding_submissions (profile_id, created_at desc);
create index if not exists coding_submissions_exercise_idx
  on public.coding_submissions (exercise_id, profile_id);

-- Columns added after the first cut of this migration, kept idempotent so an
-- environment created from an earlier revision picks them up too.
alter table public.coding_exercises
  add column if not exists solution_code text,
  add column if not exists points integer not null default 10;
alter table public.coding_submissions
  add column if not exists passed_tests integer not null default 0,
  add column if not exists total_tests integer not null default 0;
alter table public.course_reviews alter column body drop not null;

-- ─── 11. Row level security ────────────────────────────────────────────────

alter table public.course_reviews enable row level security;
alter table public.coding_exercises enable row level security;
alter table public.coding_submissions enable row level security;

-- Courses: public catalogue read, instructor/admin write.
drop policy if exists "courses_read" on public.courses;
create policy "courses_read" on public.courses
  for select using (
    public.is_admin()
    -- The direct ownership test lets an instructor `insert ... returning`
    -- their own new course: the helper queries the table and cannot see a row
    -- that is still being inserted in the same statement.
    or instructor_id = auth.uid()
    or public.is_course_instructor(id)
    or (is_published and visibility in ('public','unlisted'))
  );

drop policy if exists "courses_admin_write" on public.courses;
drop policy if exists "courses_instructor_write" on public.courses;
create policy "courses_instructor_write" on public.courses
  for all
  using (public.is_admin() or public.is_course_instructor(id))
  with check (public.is_admin() or instructor_id = auth.uid());

-- Modules: readable with their course, writable by its instructor.
drop policy if exists "modules_read" on public.modules;
create policy "modules_read" on public.modules
  for select using (
    exists (
      select 1 from public.courses c
      where c.id = course_id
        and (
          public.is_admin()
          or public.is_course_instructor(c.id)
          or (c.is_published and c.visibility in ('public','unlisted'))
        )
    )
  );

drop policy if exists "modules_admin_write" on public.modules;
drop policy if exists "modules_instructor_write" on public.modules;
create policy "modules_instructor_write" on public.modules
  for all
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id
        and (public.is_admin() or public.is_course_instructor(c.id))
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id
        and (public.is_admin() or public.is_course_instructor(c.id))
    )
  );

-- Lessons: module titles are public catalogue information (the `modules_read`
-- policy above), but lesson *content* is only readable by enrolled learners,
-- the owning instructor, administrators, or when the lesson is a free preview.
-- `course_outline()` below exposes the metadata visitors need.
drop policy if exists "lessons_read" on public.lessons;
create policy "lessons_read" on public.lessons
  for select using (
    exists (
      select 1
      from public.modules m
      join public.courses c on c.id = m.course_id
      where m.id = lessons.module_id
        and (
          public.is_admin()
          or public.is_course_instructor(c.id)
          or (c.is_published and c.visibility in ('public','unlisted') and lessons.is_free_preview)
          or exists (
            select 1 from public.enrollments e
            where e.course_id = c.id and e.profile_id = auth.uid() and e.status = 'active'
          )
        )
    )
  );

-- Public outline: titles, types, durations and preview flags for a published
-- course, without exposing lesson bodies.
create or replace function public.course_outline(target_course uuid)
returns table (
  module_id uuid, module_title text, module_summary text, module_position integer,
  lesson_id uuid, lesson_title text, lesson_type text, duration_minutes integer,
  lesson_position integer, is_free_preview boolean
)
language sql stable security definer set search_path = public
as $$
  select m.id, m.title, m.summary, m.position,
         l.id, l.title, l.lesson_type, l.duration_minutes, l.position, l.is_free_preview
  from public.modules m
  left join public.lessons l on l.module_id = m.id
  join public.courses c on c.id = m.course_id
  where m.course_id = target_course
    and (
      public.is_admin()
      or public.is_course_instructor(c.id)
      or (c.is_published and c.visibility in ('public','unlisted'))
      or exists (
        select 1 from public.enrollments e
        where e.course_id = c.id and e.profile_id = auth.uid() and e.status = 'active'
      )
    )
  order by m.position asc, l.position asc;
$$;

grant execute on function public.course_outline(uuid) to anon, authenticated;

drop policy if exists "lessons_admin_write" on public.lessons;
drop policy if exists "lessons_instructor_write" on public.lessons;
create policy "lessons_instructor_write" on public.lessons
  for all
  using (
    exists (
      select 1
      from public.modules m
      join public.courses c on c.id = m.course_id
      where m.id = module_id
        and (public.is_admin() or public.is_course_instructor(c.id))
    )
  )
  with check (
    exists (
      select 1
      from public.modules m
      join public.courses c on c.id = m.course_id
      where m.id = module_id
        and (public.is_admin() or public.is_course_instructor(c.id))
    )
  );

-- Enrolments: own rows, plus the instructor of the course may read them.
drop policy if exists "enrollments_own_read" on public.enrollments;
create policy "enrollments_own_read" on public.enrollments
  for select using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.is_course_instructor(course_id)
  );

drop policy if exists "enrollments_insert_own" on public.enrollments;
create policy "enrollments_insert_own" on public.enrollments
  for insert with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.courses c
      where c.id = course_id
        and c.is_published
        and c.visibility in ('public','unlisted')
    )
  );

drop policy if exists "enrollments_update_own" on public.enrollments;
create policy "enrollments_update_own" on public.enrollments
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

drop policy if exists "enrollments_delete_own" on public.enrollments;
create policy "enrollments_delete_own" on public.enrollments
  for delete using (profile_id = auth.uid());

-- Lesson progress: own rows; the course instructor may read them to monitor
-- their students. Writes require an active enrolment.
drop policy if exists "lesson_progress_own" on public.lesson_progress;
create policy "lesson_progress_own" on public.lesson_progress
  for select using (
    profile_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      where l.id = lesson_id
        and public.is_course_instructor(m.course_id)
    )
  );

drop policy if exists "lesson_progress_insert_own" on public.lesson_progress;
create policy "lesson_progress_insert_own" on public.lesson_progress
  for insert with check (
    profile_id = auth.uid()
    and exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      join public.enrollments e
        on e.course_id = m.course_id and e.profile_id = auth.uid()
      where l.id = lesson_id and e.status = 'active'
    )
  );

drop policy if exists "lesson_progress_update_own" on public.lesson_progress;
create policy "lesson_progress_update_own" on public.lesson_progress
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

drop policy if exists "lesson_progress_delete_own" on public.lesson_progress;
create policy "lesson_progress_delete_own" on public.lesson_progress
  for delete using (profile_id = auth.uid());

-- Quizzes and questions: instructor write (was admin-only).
drop policy if exists "quizzes_admin_write" on public.quizzes;
drop policy if exists "quizzes_instructor_write" on public.quizzes;
create policy "quizzes_instructor_write" on public.quizzes
  for all
  using (public.is_admin() or public.is_course_instructor(course_id))
  with check (public.is_admin() or public.is_course_instructor(course_id));

drop policy if exists "quiz_questions_admin_write" on public.quiz_questions;
drop policy if exists "quiz_questions_instructor_write" on public.quiz_questions;
create policy "quiz_questions_instructor_write" on public.quiz_questions
  for all
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and (public.is_admin() or public.is_course_instructor(q.course_id))
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = quiz_id
        and (public.is_admin() or public.is_course_instructor(q.course_id))
    )
  );

-- Attempts: own rows, plus the instructor of the course may review them.
drop policy if exists "quiz_attempts_own_read" on public.quiz_attempts;
create policy "quiz_attempts_own_read" on public.quiz_attempts
  for select using (
    profile_id = auth.uid()
    or public.is_admin()
    or public.is_course_instructor(course_id)
  );

drop policy if exists "quiz_attempts_admin_write" on public.quiz_attempts;
create policy "quiz_attempts_admin_write" on public.quiz_attempts
  for all using (public.is_admin()) with check (public.is_admin());

-- Certificates: public read (verification), admin insert/delete/update.
drop policy if exists "certificates_admin_update" on public.certificates;
create policy "certificates_admin_update" on public.certificates
  for update using (public.is_admin()) with check (public.is_admin());

-- Course reviews: visible reviews are public; authors manage their own;
-- the course instructor may hide/unhide reviews on their own course.
create policy "course_reviews_read" on public.course_reviews
  for select using (
    (is_published and not is_hidden)
    or profile_id = auth.uid()
    or public.is_admin()
    or public.is_course_instructor(course_id)
  );

create policy "course_reviews_insert_own" on public.course_reviews
  for insert with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.enrollments e
      where e.course_id = course_id and e.profile_id = auth.uid()
        and e.status = 'active'
    )
  );

create policy "course_reviews_update_own" on public.course_reviews
  for update
  using (profile_id = auth.uid() or public.is_admin() or public.is_course_instructor(course_id))
  with check (profile_id = auth.uid() or public.is_admin() or public.is_course_instructor(course_id));

create policy "course_reviews_delete_own" on public.course_reviews
  for delete
  using (profile_id = auth.uid() or public.is_admin());

-- Coding exercises: readable with their course; instructor write.
create policy "coding_exercises_read" on public.coding_exercises
  for select using (
    public.is_admin()
    or (course_id is not null and public.is_course_instructor(course_id))
    or (lesson_id is not null and exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      join public.courses c on c.id = m.course_id
      where l.id = lesson_id
        and (public.is_course_instructor(c.id)
             or (c.is_published and c.visibility in ('public','unlisted')))
    ))
    or (course_id is not null and exists (
      select 1 from public.courses c
      where c.id = course_id
        and c.is_published and c.visibility in ('public','unlisted')
    ))
  );

create policy "coding_exercises_instructor_write" on public.coding_exercises
  for all
  using (
    public.is_admin()
    or (course_id is not null and public.is_course_instructor(course_id))
    or (lesson_id is not null and exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      where l.id = lesson_id and public.is_course_instructor(m.course_id)
    ))
  )
  with check (
    public.is_admin()
    or (course_id is not null and public.is_course_instructor(course_id))
    or (lesson_id is not null and exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      where l.id = lesson_id and public.is_course_instructor(m.course_id)
    ))
  );

-- Coding submissions: own rows; instructor of the course may review them.
-- Rows are immutable for everyone except admins (grading integrity).
create policy "coding_submissions_own_read" on public.coding_submissions
  for select using (
    profile_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.coding_exercises ex
      where ex.id = exercise_id
        and ex.course_id is not null
        and public.is_course_instructor(ex.course_id)
    )
  );

create policy "coding_submissions_insert_own" on public.coding_submissions
  for insert with check (profile_id = auth.uid());

create policy "coding_submissions_admin_write" on public.coding_submissions
  for all using (public.is_admin()) with check (public.is_admin());

-- Coding exercise answer keys are hidden at the column level. RLS cannot hide a
-- single column, so `anon`/`authenticated` only receive the columns they need;
-- instructors read `solution_code`/`test_cases` through the server (service
-- role) after an ownership check.
revoke select on table public.coding_exercises from anon, authenticated;
grant select (
  id, course_id, lesson_id, title, instructions, starter_code, test_cases,
  difficulty, position, points, is_published, created_at, updated_at
) on public.coding_exercises to anon, authenticated;
grant insert, update, delete on public.coding_exercises to authenticated;

-- ─── 12. Storage: private course-materials bucket ──────────────────────────
-- Object layout: {course_id}/{lesson_id}/{filename}. Uploads are restricted
-- to the course instructor (or admin); downloads to enrolled learners, the
-- instructor, admins, and anyone for free-preview lessons. Thumbnails reuse
-- the existing public `project-assets` bucket under the owner's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-materials', 'course-materials', false, 104857600,
  array['application/pdf','text/csv','application/json','application/zip',
        'video/mp4','video/webm','image/png','image/jpeg','image/webp',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "storage_course_materials_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'course-materials'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.courses c
      where c.id = ((storage.foldername(name))[1])::uuid
        and (c.instructor_id = auth.uid() or public.is_admin())
    )
  );

create policy "storage_course_materials_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'course-materials'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (
      public.is_admin()
      or exists (
        select 1 from public.courses c
        where c.id = ((storage.foldername(name))[1])::uuid
          and c.instructor_id = auth.uid()
      )
      or exists (
        select 1 from public.enrollments e
        where e.course_id = ((storage.foldername(name))[1])::uuid
          and e.profile_id = auth.uid() and e.status = 'active'
      )
      or (
        (storage.foldername(name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and exists (
          select 1 from public.lessons l
          where l.id = ((storage.foldername(name))[2])::uuid
            and l.is_free_preview
        )
      )
    )
  );

create policy "storage_course_materials_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'course-materials'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.courses c
      where c.id = ((storage.foldername(name))[1])::uuid
        and (c.instructor_id = auth.uid() or public.is_admin())
    )
  )
  with check (
    bucket_id = 'course-materials'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.courses c
      where c.id = ((storage.foldername(name))[1])::uuid
        and (c.instructor_id = auth.uid() or public.is_admin())
    )
  );

create policy "storage_course_materials_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'course-materials'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.courses c
      where c.id = ((storage.foldername(name))[1])::uuid
        and (c.instructor_id = auth.uid() or public.is_admin())
    )
  );

-- ─── 13. System-maintained counters and progress ───────────────────────────
-- All trigger functions are SECURITY DEFINER: they maintain platform
-- statistics on behalf of the learner, so they must work regardless of the
-- caller's own permissions. They never read or write privileged columns
-- beyond the counters they own.

-- Catalogue counters are system-maintained: a client write that tries to
-- change them is silently reset to the stored values.
create or replace function public.protect_course_counters()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if public.is_platform_write() then
    return new;
  end if;
  new.enrollment_count := old.enrollment_count;
  new.average_rating := old.average_rating;
  new.rating_count := old.rating_count;
  new.lesson_count := old.lesson_count;
  return new;
end;
$$;

drop trigger if exists courses_protect_counters on public.courses;
create trigger courses_protect_counters
  before update on public.courses
  for each row execute function public.protect_course_counters();

-- Learners may change their own enrolment status (withdraw / re-enrol) but must
-- never be able to write their own progress. Progress is derived from
-- `lesson_progress` rows by the trigger below.
create or replace function public.protect_enrollment_progress()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if public.is_platform_write() or public.is_admin() or public.is_course_instructor(new.course_id) then
    return new;
  end if;
  new.progress_pct := old.progress_pct;
  new.completed_at := old.completed_at;
  new.last_accessed_at := old.last_accessed_at;
  new.last_lesson_id := old.last_lesson_id;
  new.enrolled_at := old.enrolled_at;
  new.course_id := old.course_id;
  new.profile_id := old.profile_id;
  return new;
end;
$$;

drop trigger if exists enrollments_protect_progress on public.enrollments;
create trigger enrollments_protect_progress
  before update on public.enrollments
  for each row execute function public.protect_enrollment_progress();

create or replace function public.sync_course_enrollment_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid := coalesce(new.course_id, old.course_id);
begin
  update public.courses c
     set enrollment_count = (
       select count(*) from public.enrollments e
       where e.course_id = v_course and e.status = 'active'
     )
   where c.id = v_course;
  return null;
end;
$$;

drop trigger if exists enrollments_sync_course_count on public.enrollments;
create trigger enrollments_sync_course_count
  after insert or update of status or delete on public.enrollments
  for each row execute function public.sync_course_enrollment_count();

-- Lesson totals are derived from real rows, never typed in by a client.
create or replace function public.sync_course_lesson_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid;
begin
  if tg_table_name = 'lessons' then
    select m.course_id into v_course
      from public.modules m
     where m.id = coalesce(new.module_id, old.module_id);
  else
    v_course := coalesce(new.course_id, old.course_id);
  end if;

  if v_course is not null then
    update public.courses c
       set lesson_count = (
         select count(*) from public.lessons l
           join public.modules m on m.id = l.module_id
          where m.course_id = v_course
       )
     where c.id = v_course;
  end if;
  return null;
end;
$$;

drop trigger if exists lessons_sync_course_count on public.lessons;
create trigger lessons_sync_course_count
  after insert or delete or update of module_id on public.lessons
  for each row execute function public.sync_course_lesson_count();

drop trigger if exists modules_sync_course_count on public.modules;
create trigger modules_sync_course_count
  after insert or delete on public.modules
  for each row execute function public.sync_course_lesson_count();

create or replace function public.sync_course_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid := coalesce(new.course_id, old.course_id);
begin
  update public.courses c
     set average_rating = coalesce((
           select round(avg(r.rating)::numeric, 2)
           from public.course_reviews r
           where r.course_id = v_course and r.is_published and not r.is_hidden
         ), 0),
         rating_count = (
           select count(*) from public.course_reviews r
           where r.course_id = v_course and r.is_published and not r.is_hidden
         )
   where c.id = v_course;
  return null;
end;
$$;

drop trigger if exists course_reviews_sync_rating on public.course_reviews;
create trigger course_reviews_sync_rating
  after insert or update or delete on public.course_reviews
  for each row execute function public.sync_course_rating();

-- Progress is derived from lesson_progress rows, never trusted from the
-- client. Any insert/update/delete recomputes the enrolment's percentage,
-- completion timestamp and resume pointer.
create or replace function public.sync_enrollment_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lesson uuid := coalesce(new.lesson_id, old.lesson_id);
  v_course uuid;
  v_profile uuid := coalesce(new.profile_id, old.profile_id);
  v_total integer;
  v_done integer;
  v_last_access timestamptz;
  v_last_lesson uuid;
begin
  select m.course_id into v_course
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where l.id = v_lesson;

  if v_course is null then
    return null;
  end if;

  select count(*) into v_total
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course;

  select count(*) into v_done
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course
    and lp.profile_id = v_profile
    and lp.completed_at is not null;

  select lp.last_accessed_at, lp.lesson_id
    into v_last_access, v_last_lesson
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_course and lp.profile_id = v_profile
  order by lp.last_accessed_at desc
  limit 1;

  update public.enrollments e
     set progress_pct = case
           when v_total = 0 then 0
           else least(100, round((v_done::numeric / v_total) * 100))::integer
         end,
         completed_at = case
           when v_total > 0 and v_done >= v_total then coalesce(e.completed_at, now())
           else null
         end,
         last_accessed_at = greatest(coalesce(e.last_accessed_at, v_last_access), v_last_access),
         last_lesson_id = coalesce(v_last_lesson, e.last_lesson_id)
   where e.profile_id = v_profile and e.course_id = v_course;

  return null;
end;
$$;

drop trigger if exists lesson_progress_sync_enrollment on public.lesson_progress;
create trigger lesson_progress_sync_enrollment
  after insert or update or delete on public.lesson_progress
  for each row execute function public.sync_enrollment_progress();

-- ─── 14. Learning notifications ────────────────────────────────────────────
-- Notifications are inserted by the platform (SECURITY DEFINER triggers and
-- functions), so they bypass the member-only notification policies.

create or replace function public.notify_on_enrollment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_slug text;
begin
  if new.status <> 'active' then
    return new;
  end if;
  select c.title, c.slug into v_title, v_slug from public.courses c where c.id = new.course_id;
  insert into public.notifications (profile_id, title, body, link)
  values (
    new.profile_id,
    'Enrolled in ' || coalesce(v_title, 'a course'),
    'You are now enrolled in ' || coalesce(v_title, 'this course') || '. Your progress is saved automatically.',
    '/learning/' || coalesce(v_slug, '')
  );
  return new;
end;
$$;

drop trigger if exists enrollments_notify on public.enrollments;
create trigger enrollments_notify
  after insert on public.enrollments
  for each row execute function public.notify_on_enrollment();

create or replace function public.notify_on_course_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_slug text;
begin
  if old.completed_at is null and new.completed_at is not null then
    select c.title, c.slug into v_title, v_slug from public.courses c where c.id = new.course_id;
    insert into public.notifications (profile_id, title, body, link)
    values (
      new.profile_id,
      'Course completed: ' || coalesce(v_title, ''),
      'You have finished every lesson in ' || coalesce(v_title, 'this course') || '. Sit the final assessment to earn your certificate.',
      '/learning/' || coalesce(v_slug, '') || '#assessment'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_notify_completion on public.enrollments;
create trigger enrollments_notify_completion
  after update of completed_at on public.enrollments
  for each row execute function public.notify_on_course_completion();

create or replace function public.notify_on_lesson_published()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid;
  v_title text;
  v_slug text;
  v_published boolean;
begin
  select m.course_id into v_course
  from public.modules m where m.id = new.module_id;

  select c.title, c.slug, c.is_published into v_title, v_slug, v_published
  from public.courses c where c.id = v_course;

  if v_published then
    insert into public.notifications (profile_id, title, body, link)
    select e.profile_id,
           'New lesson in ' || v_title,
           '"' || new.title || '" was just published in ' || v_title || '.',
           '/learning/' || v_slug
    from public.enrollments e
    where e.course_id = v_course and e.status = 'active';
  end if;
  return new;
end;
$$;

drop trigger if exists lessons_notify on public.lessons;
create trigger lessons_notify
  after insert on public.lessons
  for each row execute function public.notify_on_lesson_published();

create or replace function public.notify_on_course_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_instructor uuid;
  v_title text;
  v_slug text;
begin
  select c.instructor_id, c.title, c.slug into v_instructor, v_title, v_slug
  from public.courses c where c.id = new.course_id;

  if v_instructor is not null and v_instructor <> new.profile_id then
    insert into public.notifications (profile_id, title, body, link)
    values (
      v_instructor,
      'New review for ' || v_title,
      'A learner rated ' || v_title || ' ' || new.rating || '/5.',
      '/learning/' || v_slug
    );
  end if;
  return new;
end;
$$;

drop trigger if exists course_reviews_notify on public.course_reviews;
create trigger course_reviews_notify
  after insert on public.course_reviews
  for each row execute function public.notify_on_course_review();

-- ─── 15. Delete safeguard ──────────────────────────────────────────────────
-- A course with enrolment records is a historical record (progress,
-- certificates, reviews). It can be unpublished, never deleted.

create or replace function public.guard_course_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.enrollments e where e.course_id = old.id) then
    raise exception 'This course has enrolment records and cannot be deleted. Unpublish it instead.'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists courses_guard_delete on public.courses;
create trigger courses_guard_delete
  before delete on public.courses
  for each row execute function public.guard_course_delete();

-- ─── 16. Enrolment and access RPCs ─────────────────────────────────────────

create or replace function public.enroll_in_course(target_course uuid)
returns table (
  enrollment_id uuid,
  course_id uuid,
  enrolled_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile uuid := auth.uid();
  v_course public.courses%rowtype;
  v_existing public.enrollments%rowtype;
begin
  if v_profile is null then
    raise exception 'You must be signed in to enrol in a course.' using errcode = '42501';
  end if;

  select * into v_course from public.courses c where c.id = target_course;
  if not found then
    raise exception 'That course does not exist.' using errcode = 'P0002';
  end if;

  if not v_course.is_published or v_course.visibility not in ('public','unlisted') then
    raise exception 'That course is not available for enrolment.' using errcode = 'P0001';
  end if;

  select * into v_existing from public.enrollments e
  where e.profile_id = v_profile and e.course_id = target_course;

  if found and v_existing.status = 'active' then
    raise exception 'You are already enrolled in this course.' using errcode = 'P0001';
  end if;

  if found then
    -- Reactivate a withdrawn enrolment, keeping its progress history.
    update public.enrollments e
       set status = 'active',
           enrolled_at = now(),
           last_accessed_at = now()
     where e.profile_id = v_profile and e.course_id = target_course
    returning e.id, e.course_id, e.enrolled_at
      into enrollment_id, course_id, enrolled_at;
  else
    insert into public.enrollments (profile_id, course_id, status, last_accessed_at)
    values (v_profile, target_course, 'active', now())
    returning id, course_id, enrolled_at
      into enrollment_id, course_id, enrolled_at;
  end if;

  return next;
end;
$$;

revoke execute on function public.enroll_in_course(uuid) from public, anon;
grant execute on function public.enroll_in_course(uuid) to authenticated;

create or replace function public.record_lesson_access(target_lesson uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile uuid := auth.uid();
  v_course uuid;
begin
  if v_profile is null then
    raise exception 'You must be signed in to track lesson progress.' using errcode = '42501';
  end if;

  select m.course_id into v_course
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where l.id = target_lesson;

  if v_course is null then
    raise exception 'That lesson does not exist.' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.enrollments e
    where e.profile_id = v_profile and e.course_id = v_course and e.status = 'active'
  ) then
    raise exception 'Enrol in the course before tracking lesson progress.' using errcode = 'P0001';
  end if;

  insert into public.lesson_progress (profile_id, lesson_id, last_accessed_at)
  values (v_profile, target_lesson, now())
  on conflict (profile_id, lesson_id)
  do update set last_accessed_at = now();
end;
$$;

revoke execute on function public.record_lesson_access(uuid) from public, anon;
grant execute on function public.record_lesson_access(uuid) to authenticated;

-- ─── 17. Assessment engine: multi-type grading ─────────────────────────────
-- `quiz_questions_for_course` gains `question_type` in its return shape, so
-- it is dropped and recreated. The guards are unchanged except that
-- completion now means `completed_at is not null`.

drop function if exists public.quiz_questions_for_course(uuid);

create function public.quiz_questions_for_course(target_course uuid)
returns table (
  quiz_id uuid,
  question_id uuid,
  prompt text,
  options jsonb,
  points integer,
  question_position integer,
  question_type text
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
    qq.position,
    qq.question_type
  from public.quizzes q
  join public.quiz_questions qq on qq.quiz_id = q.id
  where q.course_id = target_course
    and q.is_published
    and auth.uid() is not null
    and exists (
      select 1 from public.courses c
      where c.id = q.course_id and (c.is_published or public.is_admin())
    )
    and (
      public.is_admin()
      or (
        (select count(*)
           from public.lessons l
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id) > 0
        and
        (select count(*)
           from public.lessons l
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id)
        =
        (select count(*)
           from public.lesson_progress lp
           join public.lessons l on l.id = lp.lesson_id
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id
            and lp.profile_id = auth.uid()
            and lp.completed_at is not null)
      )
    )
  order by qq.position asc, qq.id asc;
$$;

grant execute on function public.quiz_questions_for_course(uuid) to anon, authenticated;

-- `submit_course_quiz` keeps its signature and single-choice behaviour, and
-- now grades all four question types. Submitted answers are an array of
-- { question_id, answer_index } (single choice / true-false),
-- { question_id, answer_indices } (multiple choice) or
-- { question_id, answer_text } (short answer).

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
  v_course_slug text;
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
  v_cert_is_new boolean := false;
  v_q public.quiz_questions%rowtype;
  v_ans jsonb;
  v_correct boolean := false;
  v_your_index integer;
  v_your_indices integer[];
  v_your_text text;
  v_correct_options jsonb;
  v_your_options jsonb;
  v_correct_option text;
  v_your_option text;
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

  select c.title, c.slug into v_course_title, v_course_slug
  from public.courses c where c.id = v_quiz.course_id;

  -- The assessment unlocks only once the whole course is complete.
  select count(*) into v_lesson_total
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id;

  select count(*) into v_lesson_done
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id
    and lp.profile_id = v_profile
    and lp.completed_at is not null;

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

  -- Grade question by question. Grading happens here, inside the database;
  -- the correct answers never leave it.
  for v_q in
    select * from public.quiz_questions qq
    where qq.quiz_id = target_quiz
    order by qq.position asc, qq.id asc
  loop
    v_total := v_total + v_q.points;

    select e into v_ans
    from jsonb_array_elements(coalesce(submitted, '[]'::jsonb)) e
    where (e->>'question_id') = v_q.id::text
    limit 1;

    v_correct := false;
    v_your_index := null;
    v_your_indices := null;
    v_your_text := null;
    v_correct_options := null;
    v_your_options := null;
    v_correct_option := null;
    v_your_option := null;

    if v_q.question_type in ('single_choice', 'true_false') then
      if v_ans is not null and (v_ans->>'answer_index') ~ '^[0-9]+$' then
        v_your_index := (v_ans->>'answer_index')::integer;
        v_correct := (v_your_index = v_q.correct_index);
      end if;
      v_correct_option := v_q.options -> v_q.correct_index;
      v_your_option := case when v_your_index is null then null
                            else v_q.options -> v_your_index end;

    elsif v_q.question_type = 'multiple_choice' then
      if v_ans is not null and jsonb_typeof(v_ans->'answer_indices') = 'array' then
        select array_agg(x order by x) into v_your_indices
        from (
          select distinct (e->>0)::integer as x
          from jsonb_array_elements(v_ans->'answer_indices') e
          where (e->>0) ~ '^[0-9]+$'
        ) s;
      end if;
      v_correct := (
        v_your_indices is not null
        and v_your_indices = (
          select array_agg(x order by x) from unnest(v_q.correct_indices) as x
        )
      );
      select coalesce(jsonb_agg(v_q.options -> x order by x), '[]'::jsonb)
        into v_correct_options
        from unnest(v_q.correct_indices) as x;
      select coalesce(jsonb_agg(v_q.options -> x order by x), '[]'::jsonb)
        into v_your_options
        from unnest(coalesce(v_your_indices, '{}'::integer[])) as x;

    elsif v_q.question_type = 'short_answer' then
      v_your_text := v_ans->>'answer_text';
      v_correct := (
        v_your_text is not null
        and lower(btrim(v_your_text)) = lower(btrim(v_q.expected_answer))
      );
      v_correct_option := v_q.expected_answer;
      v_your_option := v_your_text;
    end if;

    if v_correct then
      v_score := v_score + v_q.points;
    end if;

    v_results := v_results || jsonb_build_object(
      'question_id', v_q.id,
      'prompt', v_q.prompt,
      'question_type', v_q.question_type,
      'correct_index', v_q.correct_index,
      'correct_option', v_correct_option,
      'correct_options', v_correct_options,
      'your_index', v_your_index,
      'your_option', v_your_option,
      'your_options', v_your_options,
      'correct', v_correct,
      'points', v_q.points,
      'points_awarded', case when v_correct then v_q.points else 0 end,
      'explanation', v_q.explanation
    );
  end loop;

  v_pct := case when v_total > 0 then round((v_score / v_total) * 100, 2) else 0 end;
  v_passed := v_pct >= v_quiz.pass_pct;

  insert into public.quiz_attempts (
    quiz_id, course_id, profile_id, score, total_points, percentage, passed, answers
  )
  values (
    target_quiz, v_quiz.course_id, v_profile, v_score, v_total, v_pct, v_passed,
    coalesce(submitted, '[]'::jsonb)
  )
  returning id into v_attempt_id;

  insert into public.notifications (profile_id, title, body, link)
  values (
    v_profile,
    'Assessment result: ' || coalesce(v_course_title, 'course'),
    'You scored ' || v_pct || '% on ' || coalesce(v_course_title, 'the final assessment') ||
      case when v_passed then '. You passed.' else '. You need ' || v_quiz.pass_pct || '% to pass.' end,
    '/learning/' || coalesce(v_course_slug, '') || '#assessment'
  );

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
      v_cert_is_new := true;
    end if;

    if v_cert_is_new then
      insert into public.notifications (profile_id, title, body, link)
      values (
        v_profile,
        'Certificate issued: ' || coalesce(v_course_title, ''),
        'Your SYNTRIX certificate for ' || coalesce(v_course_title, 'this course') ||
          ' is ready. Verify it any time with code ' || v_cert_code || '.',
        '/certificates/' || v_cert_code
      );
    end if;

    -- Reputation for passing, paid once per course.
    perform public.award_reputation(
      v_profile,
      'course_passed',
      'course',
      v_quiz.course_id::text,
      'Passed the final assessment for ' || coalesce(v_course_title, 'a SYNTRIX course')
    );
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

-- ─── 18. Backfill catalogue counters from existing rows ────────────────────

update public.courses c
   set lesson_count = (
     select count(*) from public.lessons l
       join public.modules m on m.id = l.module_id
      where m.course_id = c.id
   );

update public.courses c
   set enrollment_count = (
     select count(*) from public.enrollments e
     where e.course_id = c.id and e.status = 'active'
   );

-- Existing enrolments keep their stored progress; the sync trigger takes
-- over from the next progress change. Resume pointers start empty.


-- ─── 19. Rollback notes (manual, review before running) ────────────────────
-- This migration is additive: no Phase 1/2 table or column is dropped and no
-- existing row is deleted. To reverse it:
--
--   1. drop trigger enrollments_protect_progress, enrollments_sync_course_count,
--      enrollments_notify, enrollments_notify_completion, lesson_progress_sync_enrollment,
--      lessons_notify, lessons_sync_course_count, modules_sync_course_count,
--      course_reviews_notify, course_reviews_sync_rating, courses_guard_delete,
--      courses_protect_counters, courses_updated_at on their tables;
--   2. drop function enroll_in_course(uuid), record_lesson_access(uuid),
--      course_outline(uuid), quiz_questions_for_course(uuid), submit_course_quiz(uuid, jsonb),
--      is_course_instructor(uuid), protect_course_counters(), protect_enrollment_progress(),
--      sync_course_enrollment_count(), sync_course_rating(), sync_course_lesson_count(),
--      sync_enrollment_progress(), notify_on_enrollment(), notify_on_course_completion(),
--      notify_on_lesson_published(), notify_on_course_review(), guard_course_delete();
--   3. restore the previous quiz_questions_for_course / submit_course_quiz definitions
--      from migrations 0007/0014 if single-type grading is required;
--   4. drop table course_reviews, coding_submissions, coding_exercises;
--   5. drop the course-materials bucket and its four storage policies;
--   6. drop the columns added to courses/modules/lessons/enrollments/lesson_progress/
--      certificates/quiz_questions (see sections 4–9);
--   7. recreate the profiles role check and set_user_role without 'instructor'.
--
-- Existing learner progress, enrolments and certificates are untouched by the
-- reverse direction because none of the new columns replace an old one.
