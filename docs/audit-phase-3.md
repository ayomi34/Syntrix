> **Update:** the gaps listed in this audit were closed in Phase 3. See
> [`docs/phase-3-lms-report.md`](./phase-3-lms-report.md) for what was built,
> the migration (`supabase/migrations/0028_lms_phase3.sql`) and the verification
> results.

# SYNTRIX 2.0 — Technical audit and implementation plan

Audit date: 2026-12-03
Audited against: the live Supabase project `rtxugsvtfyzbhczufdcl`, the live
Vercel project `syntrix` (team `mides-projects-1f24f98f`), and the
repository at `main` commit `acd0c0e`.

This document records what already exists, what is missing for the SYNTRIX 2.0
brief, and the order in which the work will be done. Nothing here is a
proposal for mock data or simulated behaviour: every line of new work lands in
the database, in a server route, or behind row-level security.

---

## 1. What the platform already does

The repository is a Next.js 14 App Router application with TypeScript, Tailwind
and `@supabase/ssr`. It has 51 routes, 7 API routes, 20 migrations and 50
passing unit tests.

**Verified to exist and work:**

| Area | State |
| --- | --- |
| Authentication | Supabase Auth with cookie sessions, `getSessionContext` / `requireSession` / `requireAdmin` gates, middleware session refresh |
| Dataset repository | 28 published catalogue entries, tags, bookmarks, ratings, reviews, versions, preview with real CSV statistics, server-side download with a signed URL and a download counter |
| Unified search | `public.unified_search` across seven modules, trigram indexes, public-visibility rules (migration `0020`) |
| Reputation | Append-only `reputation_ledger`, published `reputation_rules`, one award per contribution, course completion awards |
| Learning | 11 courses, modules, lessons, quizzes, server-side grading, `enrollments`, `lesson_progress`, certificates with an evidence guard |
| Competitions | `competitions`, `teams`, `team_members`, `competition_participants`, `submissions`, private ground truth bucket, automated scoring (`src/lib/scoring.ts`: RMSE, MAE, MSE, MAPE, R², accuracy, F1, AUC) and an isolated Python service scaffold in `python/evaluation-service` |
| Community | `posts`, `comments`, `post_votes`, `follows`, `reports`, moderation RPCs |
| Administration | Audited database decisions for dataset moderation, organisation verification and report resolution; role changes through `set_user_role` |
| Security | RLS on every table, scoped Storage policies, `audit_logs`, per-IP rate limiting, `ai_usage` quota, service-role key confined to server code |
| Verification | `supabase/tests/phase2_regression.sql` — 36 checks, all passing live, self-cleaning |

**Reusable infrastructure that SYNTRIX 2.0 builds on:** `src/lib/scoring.ts`
(metrics), `src/lib/dataset-preview.ts` (CSV parsing, inference, statistics),
`src/lib/validation.ts` (zod schemas), `src/lib/audit.ts`, `src/lib/rate-limit.ts`,
`src/lib/constants.ts` (taxonomy, Nigerian states, licences, formats),
`src/lib/auth.ts`, `src/lib/supabase/server.ts` (member client + service-role
client), `src/lib/ai/openrouter.ts` (AI provider proxy with usage accounting),
`python/evaluation-service` (isolated Python runner).

---

## 2. Gaps against the SYNTRIX 2.0 brief

### A. Advanced dataset repository

Present: upload with validation, approval workflow, preview, ratings, reviews,
bookmarks, versions, download counter, search and filtering.

Missing:

1. **Downloads in CSV, XLSX, JSON and ZIP.** Today the file is whatever the
   uploader supplied and is served verbatim. There is no format conversion and
   no format-specific download route.
2. **Draft → submit → approve → resubmit workflow.** The upload form creates a
   dataset directly in `pending`. There is no draft state in the interface, no
   resubmission path after a rejection, and no update history beyond the
   `dataset_versions` table.
3. **Public and private datasets.** `datasets` has no visibility column, so
   every uploaded file is effectively public.
4. **Contributors and attribution.** Only `uploaded_by` exists.
5. **Personal collections.** Bookmarks exist; named collections do not.
6. **Developer API.** There is no API surface at all: no keys, no endpoints,
   no documentation, no usage statistics, no revocation.
7. **Dataset Playground.** Nothing exists. There is a read-only preview table
   but no interactive analysis, no statistics, no charts, no cleaning, no
   export of a processed dataset.

### B. Competitions and weekly challenges

Present: schema, teams, registration table, submissions, automated scoring,
leaderboard page, ground-truth route.

Missing: competition creation in the interface (the page exists but is not
wired to an insert), registration flow, participant dashboard, prize tables in
₦, winner announcement, certificates for winners, archive state, submission
history, and the whole Weekly SYNTRIX Challenge framework (scheduling, series
identity, per-week challenges).

### C. LMS

Present: courses, modules, lessons, quizzes, grading, enrolment, progress,
certificates, `/certificates/[code]`.

Missing: instructor identity on a course, lesson types (video, text, exercise),
downloadable materials, interactive coding exercises, course reviews, student
and instructor dashboards, certificate QR codes, and a verification page that
proves authenticity.

### D. AI Lab

Present: a single-turn AI assistant proxy (`/api/ai`) with a daily quota and
`ai_usage` accounting.

Missing: conversations and message history, file upload and analysis, the six
named assistants (data analyst, Python, SQL, research, visualisation,
statistics, report generator), deterministic statistics computed from real
data rather than model estimates, and report export.

### E. Community and collaboration

Present: posts, comments, votes, follows, reports.

Missing: community groups, post bookmarks, reactions, direct messages,
project collaboration requests and project-level messaging.

### F–K. Repositories, notebooks, model hub, portfolio, career hub, data explorer

Nothing exists. The tables are absent from the schema and there are no routes.

### L–N. Integration, administration and acceptance

The administration area covers datasets, organisations, community, competitions,
users and announcements. It has no views over the new modules, no AI usage
monitoring, no platform analytics and no API-key administration.

---

## 3. Architecture decisions

**One migration per phase.** Each phase adds a numbered migration that is
applied to the live database and mirrored in `supabase/migrations/`, so a
fresh install reproduces production exactly.

**Authorisation lives in the database.** New tables get RLS immediately; new
decisions that need an audit trail get a `security definer` function that
checks the role, performs the change, writes the audit row and notifies the
affected member — the pattern established by migration `0018`.

**Privileged work happens server-side.** File signing, evaluation, statistics
over uploaded data, API-key hashing and report generation all run in route
handlers with the service-role client. No service-role key is ever imported by
a client component.

**Execution isolation.** The brief forbids running untrusted user code on the
application server. Two execution paths are needed:

* *Data analysis that must be trusted and reproducible* (statistics, charts,
  playground transformations) runs on the server over the real uploaded file
  using deterministic TypeScript implementations, and in the browser for
  interactive manipulation of rows already fetched. Nothing is estimated by a
  language model.
* *Arbitrary user code* (notebooks, coding exercises, model scripts) must run
  in a sandbox. The repository already contains the sandbox contract —
  `python/evaluation-service` — but that service is a scaffold, not a running
  deployment. The integration is implemented against that contract, and the
  platform reports the dependency honestly when the service is not deployed
  rather than pretending to execute code.

**No fabricated statistics.** The Nigeria Data Explorer is built on
`indicators` / `indicator_values` rows that carry their provenance. Values are
displayed only when a real row exists, official figures link to the publisher
rather than being reproduced, and estimates are labelled as estimates. Where
no official series is available, the explorer reports the platform's own
verified catalogue composition instead of inventing national figures.

**Dependencies added.** `qrcode` (certificate QR codes) and nothing else.
Charts are hand-built SVG components; XLSX export is a small in-repo writer
(`src/lib/xlsx.ts`) so no spreadsheet dependency with a known advisory enters
the tree.

---

## 4. Implementation order

| Phase | Deliverable | Verification |
| --- | --- | --- |
| 1 | Dataset platform: draft/approve/resubmit workflow, visibility, contributors, collections, format-aware downloads (CSV/XLSX/JSON/ZIP), developer API with keys, rate limits, usage statistics, request history and documentation, Dataset Playground | Live migration, live API probe with a real key, live regression suite extension |
| 2 | Competitions: creation, registration, teams, participant dashboard, submission history, prizes in ₦, winner certificates, archives, Weekly SYNTRIX Challenge framework | Live migration, live end-to-end submission and leaderboard probe |
| 3 | LMS: instructor identity, lesson types, materials, coding exercises, course reviews, dashboards, certificate QR and public verification | Live migration, live certificate issuance and verification probe |
| 4 | AI Lab: conversations, file management, six assistants, deterministic statistics engine, charts from real data, structured reports with export | Live migration, live analysis probe over a real uploaded file |
| 5 | Community: groups, bookmarks, reactions, direct messages, collaboration requests, project messaging | Live migration, live messaging and collaboration probe |
| 6 | Ecosystem: repositories, notebooks, model hub, research portfolio, career hub, Nigeria Data Explorer | Live migration, live cross-module link probe |
| 7 | Cross-module integration, administration views, platform analytics, full regression suite, deployment and production verification | Live regression suite, production smoke checks |

Each phase ends with the work committed on the session branch, merged through a
pull request, deployed to production and verified against the live site.
