# SYNTRIX Phase 3 — Learning Management System

**Status:** implemented, built and tested against the live Supabase project
(`rtxugsvtfyzbhczufdcl`, eu-central-1). One infrastructure item remains
outstanding: deploying the Python sandbox service (see §9).

**Scope guardrails respected:** Phase 1 (datasets) and Phase 2 (competitions)
were not rebuilt. No table from those phases was dropped or renamed, no user
record was modified, and the existing Learning Centre data (11 courses, 33
modules, 66 lessons, 88 questions, 2 enrolments) is intact.

---

## 1. What existed before this phase

| Area | Before |
|------|--------|
| Course model | `title, slug, description, category, level, duration_hours, is_published` |
| Lessons | Markdown body + duration only; no format, media, files or previews |
| Enrolment | A row with `progress_pct`; percentage recomputed **in the browser** |
| Quizzes | MCQ only, single `correct_index`, one quiz per course |
| Certificates | Printed page, code-only verification, no QR, no PDF, no status |
| Roles | `user, competition_organiser, dataset_moderator, community_moderator, admin, super_admin` — no instructor |
| Reviews, coding, dashboards | absent |

## 2. Database changes

One reversible migration: `supabase/migrations/0028_lms_phase3.sql` (also
applied live). Highlights:

**Courses** — `instructor_id` (FK → profiles), `thumbnail_url`,
`learning_objectives[]`, `tags[]`, `visibility (public|unlisted|private)`,
`estimated_minutes`, `enrollment_count`, `average_rating`, `rating_count`,
`lesson_count`, `updated_at`; indexes on instructor/category/level/visibility.

**Lessons** — `lesson_type` (`text, video, embed, pdf, dataset, exercise, quiz,
external`), `description`, `video_url`, `external_url`, `file_path/file_name/
file_size_bytes` (course storage), `is_free_preview`, `updated_at`.

**Enrolments** — `status (active|completed|withdrawn)`, `last_accessed_at`,
`last_lesson_id`, `updated_at`; `lesson_progress.last_accessed_at`, nullable
`completed_at` (so a lesson can be reopened).

**Assessments** — `quiz_questions.question_type`
(`single_choice|multiple_choice|true_false|short_answer`), `correct_indices[]`,
`expected_answer`, `correct_index` relaxed to `-1` for non-single types, plus a
shape check per type. `quiz_instructions`, `time_limit_minutes` and
`max_attempts` were already present and are now surfaced.

**New tables**
- `course_reviews` — unique (profile, course), 1–5 stars, optional title/body,
  `is_published`, `is_hidden`, timestamps.
- `coding_exercises` — instructions, starter code, `solution_code`,
  `test_cases` (JSON array of `{name, code}`), difficulty, points, position,
  lesson/course link, publication flag.
- `coding_submissions` — code, pass flag, per-test results, pass counts,
  duration, timestamps.

**Derived, never client-written**
- `sync_enrollment_progress()` — recalculates enrolment % and `completed_at`
  from `lesson_progress` rows on every insert/update/delete.
- `sync_course_enrollment_count()`, `sync_course_rating()`,
  `sync_course_lesson_count()` — maintain catalogue counters from real rows.
- `protect_course_counters()` and `protect_enrollment_progress()` — strip any
  attempt by a learner to write their own progress, ratings or counts.
- `guard_course_delete()` — refuses deletion once an enrolment exists.

**RPCs**
- `enroll_in_course(course_id)` — publication check, duplicate guard, re-enrol
  for withdrawn rows.
- `record_lesson_access(lesson_id)` — resume point, enrolment required.
- `course_outline(course_id)` — public curriculum metadata (titles, types,
  durations, preview flags) with no lesson bodies.
- `quiz_questions_for_course(course_id)` — returns typed questions without the
  answer key, only when every lesson is complete (or caller is admin).
- `submit_course_quiz(quiz_id, answers)` — grades all four question types,
  enforces attempt limits, stores the attempt, issues the certificate on a pass,
  awards reputation and writes notifications.
- `set_user_role` — extended with `instructor`.

**Storage** — new private bucket `course-materials`
(100 MB/file, PDF, CSV, JSON, XLSX, DOCX, ZIP, MP4, WebM, PNG/JPEG/WebP),
objects keyed `course-materials/<course-id>/<uuid>-<name>`. Course thumbnails
reuse the existing public `project-assets` bucket under
`project-assets/<uid>/course-thumbnails/…` (no duplicate image bucket).

## 3. Access control (verified, not just declared)

| Actor | Can | Cannot |
|-------|-----|--------|
| Visitor | Browse published catalogue, read public outline, open free-preview lessons, verify any certificate | Read lesson bodies, enrolments, attempts |
| Learner | Enrol/withdraw, read enrolled course lessons and materials, take the assessment, review once, download own certificate | Write progress, write questions/courses, read another learner's attempts, review without enrolling |
| Instructor | Create/edit/publish own courses; manage modules, lessons, uploads, assessments, exercises; read own students' progress and attempts | Touch another instructor's course; see other instructors' students |
| Admin | Everything, plus publish/visibility, certificate revoke/restore, review moderation, role assignment | — |

Lesson bodies are protected: the `lessons_read` policy requires enrolment, the
course instructor, admin, or `is_free_preview` on a published course. Lesson
**metadata** for visitors comes only from `course_outline()`.

`coding_exercises.solution_code` is revoked from `anon`/`authenticated` at the
column level (RLS cannot hide a single column); instructors read it server-side
after an ownership check.

## 4. Application surface added

**Student**
- `/learning` — search, category chips, tag chips, level filter, five sorts,
  live counts, ratings, progress badges.
- `/learning/[slug]` — instructor card, objectives, tags, curriculum with
  completion ticks and locks, enrolment/resume/withdraw, assessment, reviews
  with distribution + edit/delete.
- `/learning/[slug]/lessons/[lessonId]` — one lesson per format (video with
  YouTube/Vimeo/MP4 handling, embedded resource in a sandboxed iframe, PDF and
  dataset with signed download URLs, external resource, coding exercise, quiz
  pointer, markdown text), prev/next, mark complete, resume tracking.
- `/dashboard/learning` — overall progress, per-course resume, recently
  accessed lessons, upcoming assessments, assessment results, certificates,
  activity timeline — every number from Supabase.

**Instructor (`/instructor`)**
- Course list with live engagement (students, completions, attempts, passes,
  lessons, rating).
- Create / edit course (slug, category, level, duration, objectives, tags,
  thumbnail upload, visibility, publish).
- Curriculum manager: modules and lessons with reorder, delete, per-type
  fields, file upload with byte-level progress, free-preview toggle.
- Assessment builder: settings (pass mark, attempts, time limit, publish) and
  four question types with answer keys and explanations.
- Python exercises: instructions, starter code, reference solution, test
  assertions, difficulty, points, lesson link, publish, submission counts.
- Student roster: progress, last activity, latest/best attempt, certificate link.

**Admin (`/admin/learning`)**
- All courses with publish toggle, visibility, owner, stats.
- Certificate list with revoke/restore.
- Review moderation (hide/restore).

**Certificates**
- `/certificates` — verify by code, plus the signed-in learner's list.
- `/certificates/[code]` — QR code (server-generated), verification URL,
  instructor name, status, admin revocation banner, real PDF download (jsPDF,
  QR embedded) and print.

## 5. Notifications

Trigger-based, written by the database, never by the browser:
enrolment, course completion, new lesson published (to active learners),
assessment result (pass or fail with the pass mark), certificate issued, new
review (to the instructor). All land in the existing `notifications` table and
inbox.

## 6. Python sandbox

- New `POST /execute` in `python/evaluation-service/main.py`: runs learner code
  in a **separate child process** (`python -I`, cleared environment, temp cwd,
  `RLIMIT_CPU/AS/FSIZE/NOFILE`, 6 s wall clock), captures stdout/stderr, runs
  instructor assertions, returns structured results.
- `POST /api/learning/code/run` authenticates, rate limits (20/min/user), sends
  the exercise's assertions, stores every graded run in `coding_submissions`,
  and returns `503 {configured:false}` with a plain-language message when the
  service is unreachable — nothing is simulated.
- `python/evaluation-service/Dockerfile` ships the deployment recipe
  (`--network=none --read-only --memory=1g --cpus=1`, unprivileged user).
- Editor: Prism syntax highlighting layered under a native textarea, line
  numbers, run output, per-check pass/fail, "Solved" badge from real submissions.

## 7. Verification performed

**Automated**
- `npm run typecheck` — clean.
- `npm run build` — succeeds; new routes `/instructor/*`, `/learning/[slug]/lessons/*`,
  `/admin/learning`, `/certificates` included.
- `npm test` — **131 tests pass** (was 50). New `tests/learning.test.ts` covers
  curriculum helpers, progress derivation, rating distribution, and every LMS
  authoring schema (course, lesson, module, quiz, question types, review,
  exercise, slugify).

**Live database (each check ran in a transaction that was rolled back)**

| Check | Result |
|-------|--------|
| `enroll_in_course` | created 1 enrolment, triggered 1 notification |
| Duplicate/re-enrol body | guarded by the function (single row per learner/course) |
| Lesson completion → progress | 1 of 6 lessons → **17%**, `completed_at` still null |
| Learner tampering with `progress_pct` | update ignored, stayed **17%** |
| All lessons complete | progress **100%**, `completed_at` set |
| `quiz_questions_for_course` before completion | **0 rows**; after → **8 rows** |
| `submit_course_quiz` with correct answers | **100%**, passed, certificate `41FE316C8EE4`, 4 notifications, 1 attempt |
| Review by enrolled learner | inserted; course `average_rating = 5.00`, `rating_count = 1` |
| Review without enrolment | `42501` RLS violation |
| `lesson_progress` without enrolment | `42501` |
| Learner writing `quiz_questions` | `42501` |
| `quiz_attempts` read by a non-owner | **0 rows** |
| Instructor creates course → module → lesson → exercise → publish | succeeded |
| Instructor writing another instructor's module | `42501` |
| Instructor creating a course owned by someone else | `42501` |
| Anonymous lesson bodies | **0 rows**; public outline **6 rows** for the same course |
| Enrolled learner lesson bodies | **6 rows** |
| Counters | `enrollment_count` and `lesson_count` updated by triggers |

## 8. Manual test checklist

1. Sign in as a learner → `/learning` → filter, search, sort.
2. Open a course → open the free-preview lesson without enrolling.
3. Enrol → resume → mark lessons complete → watch the percentage move.
4. Finish all lessons → sit the assessment (mixed question types) → pass.
5. Check `/dashboard/learning`, the notification inbox and the certificate page;
   download the PDF and scan the QR.
6. Enrol a second account → submit a review → edit it → delete it.
7. Promote an account to **Instructor** in `/admin/users` → `/instructor` →
   create a course, add modules/lessons (each type), upload a PDF, add questions
   and an exercise, publish → verify it in `/learning` and as `/admin/learning`.
8. With a course that has learners, try deleting it → refused with an
   explanation.
9. Set `PYTHON_EXECUTION_URL` + `SYNTRIX_EVAL_TOKEN` → run an exercise; without
   them, confirm the editor reports execution unavailable.

## 9. Outstanding infrastructure

| Item | Requirement |
|------|-------------|
| Python sandbox deployment | Build `python/evaluation-service/Dockerfile`, run with no egress, set `PYTHON_EXECUTION_URL` and `SYNTRIX_EVAL_TOKEN` on the web app. Until then coding exercises show "execution not configured" (honest state, no simulated output). |
| Instructor accounts | Roles are assigned by an administrator (`/admin/users` → Instructor). No self-service instructor signup was added. |
| Seeded courses | The 11 existing courses have no `instructor_id` (created before instructors existed). An admin can assign ownership, or leave them as platform courses. |
| Email notifications | Learning notifications are in-app (existing architecture). No transactional email provider is configured. |
| Certificate PDF storage | PDFs are generated in the browser on demand; no copy is stored in Supabase Storage (avoids duplicate state). |

## 10. Files of record

- Migration: `supabase/migrations/0028_lms_phase3.sql`
- Types: `src/lib/types.ts` · Validation: `src/lib/validation.ts` · Constants: `src/lib/constants.ts`
- Read helpers: `src/lib/learning.ts` · Server guard: `src/lib/learning-server.ts`
- API: `src/app/api/learning/*`, `src/app/api/instructor/*`, `src/app/api/admin/learning/route.ts`
- UI: `src/components/learning/*`, `src/components/instructor/*`, `src/components/admin/lms-actions.tsx`
- Pages: `src/app/learning/*`, `src/app/instructor/*`, `src/app/admin/learning`, `src/app/certificates/*`, `src/app/dashboard/learning`, `src/app/dashboard/profile`
- Sandbox: `python/evaluation-service/main.py`, `Dockerfile`, `python/README.md`; proxy `src/app/api/learning/code/run/route.ts`
- Tests: `tests/learning.test.ts`
