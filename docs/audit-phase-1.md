# SYNTRIX 2.0 — Phase 1 Technical Audit

**Audited:** 2026-12-03
**Repository:** `ayomi34/Syntrix` (branch `arena/d93726a7-syntrix`, base `469eeb0`)
**Backend:** Supabase project `rtxugsvtfyzbhczufdcl` (PostgreSQL 17.12)
**Production:** `https://syntrix-beta.vercel.app` → Vercel project `syntrix` (`prj_UWXVsWqCR5aiDQU0BRrF3MREHDvN`), team `team_AspmPTXjvAL4L1GW0c7fHSG0`

Nothing in this audit changed production data. All live probes were read-only
or self-cleaning, and were verified to leave zero residue.

---

## 1. Executive summary

SYNTRIX is a **real, working platform**, not a prototype. It already has a
production domain, a live database, genuine server-side grading, an automated
competition scoring engine, RLS on every table, storage buckets, an audit log
and a full set of 46 application routes.

The audit found:

- **6 confirmed defects** that break working features for real users (two of
  them silently zero out the platform's engagement statistics).
- **7 security weaknesses**, two of which allow a signed-in member to escalate
  privileges or forge platform metrics.
- **9 modules from the specification that have no data model at all** and must
  be built rather than repaired.
- **No technical debt that requires a rewrite.** The stack, conventions and
  brand system are sound and should be preserved.

The highest-value finding is that SYNTRIX's own protective database triggers
are cancelling the platform's legitimate statistics writes. The same mechanism
that stops a member from editing their own reputation also stops the platform
from ever recording a download, a view or a reputation award. This is why the
live counters read `0 downloads` and why every member has `0 points`.

---

## 2. Architecture inventory

### 2.1 Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 14.2.35 App Router, React 18.3, TypeScript 5.5 | 46 routes |
| Styling | Tailwind 3.4 + shadcn-style primitives (`src/components/ui`) | Green-and-white brand intact |
| Backend | Supabase — PostgreSQL 17.12, Auth, Storage, RLS | 31 tables, 20 functions, 17 triggers |
| AI | OpenRouter via `src/lib/ai/openrouter.ts` | Server-side proxy only |
| Deployment | Vercel (Next.js preset), GitHub integration | Production branch `main` |

### 2.2 Route map (46 pages, 6 route handlers)

```
/                              landing with live platform counts
/(auth)/login signup forgot-password update-password
/about  privacy  terms  pricing
/datasets  /datasets/[slug]  /datasets/new
/competitions  /competitions/[slug]  /[slug]/submit  /[slug]/leaderboard  /competitions/new
/learning  /learning/[slug]
/community  /community/[id]  /community/new
/projects  /projects/[slug]  /projects/new
/organisations  /organisations/[slug]  /organisations/new
/people  /people/[username]
/dashboard  /dashboard/{datasets,competitions,learning,profile,projects,settings}
/admin  /admin/{announcements,community,competitions,datasets,organisations,users}
/ai  /certificates/[code]  /notifications
```

Route handlers: `/api/ai`, `/api/submissions`, `/api/competitions/[id]/ground-truth`,
`/api/payments/initialize`, `/api/health`, `/auth/callback`.

### 2.3 Database inventory (31 tables, all with RLS enabled)

| Table | Rows | Purpose |
|---|---|---|
| `courses` / `modules` / `lessons` | 11 / 33 / 66 | Learning catalogue |
| `quizzes` / `quiz_questions` / `quiz_attempts` | 11 / 88 / 0 | Graded assessments |
| `enrollments` / `lesson_progress` | 2 / 9 | Learner progress |
| `certificates` | 0 | Verifiable credentials |
| `datasets` | 28 | Repository (all catalogue entries) |
| `profiles` / `profile_private` | 1 / 1 | Members and private fields |
| `posts` / `comments` / `post_votes` | 0 / 0 / 0 | Community |
| `competitions` / `competition_participants` / `submissions` / `teams` / `team_members` | 0 | Competitions |
| `projects` / `project_members` | 0 / 0 | Portfolio |
| `organisations` / `organisation_members` | 0 / 0 | Institutions |
| `notifications` / `reports` / `audit_logs` / `ai_usage` / `payment_orders` | 0 | Platform operations |

Storage buckets: `avatars` (public), `datasets` (public), `project-assets`
(public), `org-logos` (public), `submissions` (private), `ground-truth` (private).
**All six buckets currently hold zero objects.**

Edge Functions: **none**. Privileged work is done by Next.js route handlers
using the service-role key, which is a valid pattern for this stack.

### 2.4 Authentication

| Setting | Value | Assessment |
|---|---|---|
| `mailer_autoconfirm` | `true` | Email verification is **not** enforced. SMTP is not configured, so confirmation mail could not be delivered anyway. |
| `password_min_length` | `6` | Weaker than the app's own signup form, which demands 8 chars + letter + number. |
| `uri_allow_list` | `""` (empty) | Redirect allow-list is unrestricted — an open-redirect / token-interception risk on the OAuth callback. |
| `security_captcha_enabled` | `false` | Sign-up and password reset are only rate-limited by GoTrue's built-in counters. |
| `refresh_token_rotation_enabled` | `true`, reuse interval 10s | Good. |
| `sessions_inactivity_timeout` / `sessions_timebox` | `0` | No session lifetime cap. |

---

## 3. Confirmed defects

Each was reproduced against the live database.

### D1 — Dataset download and view counters are frozen for every signed-in member
**Severity: high (breaks a headline feature)**

`protect_dataset_moderation` resets `download_count`/`view_count` to their old
values for any update made by a non-moderator. `record_dataset_download()` is
`SECURITY DEFINER` but still runs with the caller's JWT claims, so the trigger
cancels its own increment.

Reproduced live:

```
anonymous visitor  -> download_count = 1   (works)
signed-in member   -> download_count = 0   (silently dropped)
```

The platform therefore reports "0 downloads" on all 28 datasets, and the
"Most downloaded" sort in `/datasets?sort=downloads` is meaningless.

### D2 — The reputation system is entirely dead
**Severity: high**

`award_points(target, amount)` is never called from anywhere in the codebase,
and when called it is cancelled by `protect_profile_privileged_columns` for the
same reason as D1. Every member has `0 points`; the points column is displayed
on `/people`, profiles, the header and the dashboard but can never be non-zero.
Module 3 requires a transparent, fraud-resistant points economy.

### D3 — `organisations` RLS: organisation members cannot see or edit their own organisation
**Severity: high (broken workflow)**

```sql
EXISTS (SELECT 1 FROM organisation_members om
        WHERE (om.organisation_id = om.id) AND (om.profile_id = auth.uid()))
```

`om.organisation_id = om.id` compares a column to itself — the subquery is
uncorrelated with the outer `organisations` row. The same defect exists in
`orgs_update_owner_or_admin`. `project_members` shows the correct pattern
(`p.id = project_members.project_id`), confirming these two are typos.

### D4 — `projects` RLS: collaborators cannot see or edit their own project
**Severity: high (broken workflow)**

Same self-correlation defect:

```sql
EXISTS (SELECT 1 FROM project_members pm
        WHERE (pm.project_id = pm.id) AND (pm.profile_id = auth.uid()))
```

A non-public project a collaborator belongs to is invisible to them.

### D5 — An `admin` can promote themselves to `super_admin`
**Severity: medium (privilege escalation)**

`profiles_admin_update` allows `is_admin()`, which is true for both `admin` and
`super_admin`. The UI hides the `super_admin` option from non-super-admins, but
the role change is a direct client-side `profiles.update()`, so the UI is the
only control. The specification forbids relying on hidden frontend buttons.

### D6 — Storage policies are not scoped to buckets or namespaces
**Severity: medium**

`storage_authenticated_upload` grants `INSERT` on **every** bucket to **every**
authenticated user, with no path restriction. A signed-in member can therefore
write into the private `ground-truth` bucket (competition answer keys) and the
private `submissions` bucket. `storage_owner_update` and `storage_owner_delete`
are equally unscoped. Conversely, `ground-truth` has **no read policy**, so an
organiser cannot read the file they uploaded through the Storage API.

### D7 — `quiz_questions_for_course` can leak a question paper to anonymous visitors
**Severity: low (latent)**

The completion test compares the course's lesson count with the caller's
`lesson_progress` count. For an anonymous caller `auth.uid()` is `NULL`, so the
count is `0`; if a course ever has **zero** lessons the comparison `0 = 0`
succeeds and the paper is served to the public. All 11 current courses have six
lessons, so this is not exploitable today, but it must be closed before any
course can be published without lessons.

---

## 4. Security findings

| # | Finding | Risk |
|---|---|---|
| S1 | `record_dataset_download` / `record_dataset_view` are callable by `anon` with no rate limit or proof of download. Any visitor can inflate engagement counters arbitrarily. | Metric integrity |
| S2 | `award_points` is `SECURITY DEFINER`, executable by `public`, with **no authorization check**. It is currently neutralised only by the D2 trigger bug — fixing D1/D2 naively would turn it into a live self-award exploit. | Reputation integrity |
| S3 | Audit logs are written **from the browser** (`src/components/admin/actions.tsx`). The policy `audit_insert` allows `actor_id = auth.uid()`, so any member can forge audit entries attributed to themselves. | Audit integrity |
| S4 | Role assignment is a client-side `profiles.update()`. | Privilege escalation (D5) |
| S5 | `uri_allow_list` empty, `mailer_autoconfirm` on, `password_min_length` 6, no CAPTCHA. | Account takeover / abuse |
| S6 | Dataset files are uploaded to the **public** `datasets` bucket; the URL is stored before moderation approval, so the moderation gate is bypassable if the URL leaks. | Content moderation bypass |
| S7 | File type/size validation is **client-side only** (`validateDatasetFile`). The API accepts any file. | Upload abuse |

---

## 5. Module readiness against the specification

| Module | State | Gap |
|---|---|---|
| 1 Dataset repository | **partial** | Catalogue + upload + moderation work. Missing: tags, bookmarks, collections, ratings, reviews, version history, previews, playground, real file download, publication dates. |
| 2 Competitions | **partial** | Engine, scoring, leaderboard work. Zero competitions seeded. Missing: weekly challenges, archives, certificates, admin CRUD. |
| 3 Profiles & reputation | **partial** | Profiles, follow, directory work. Points system dead (D2). Missing: education, experience, portfolio links, privacy controls. |
| 4 Learning | **strong** | 11 courses, graded assessments, server-side grading, attempt limits, certificates — all verified end-to-end. Missing: instructor role, reviews, student/instructor dashboards, video/downloadable resources, coding exercises. |
| 5 AI Lab | **stub** | Single generic chat proxy at `/api/ai`. No tools, uploads, history, code execution. |
| 6 Community | **partial** | Posts, comments, votes exist; zero rows. Missing: threads, bookmarks, communities, DMs, collaboration invitations, moderation queue UI depth. |
| 7 Projects | **partial** | CRUD exists; broken collaborator RLS (D4). Missing: screenshots, collaborators UI, datasets link, comments, likes. |
| 8 Notebooks | **absent** | No data model, no route. Execution infra not deployed (`python/evaluation-service` exists but is unconfigured). |
| 9 Model Hub | **absent** | No data model, no route. |
| 10 Nigeria Data Explorer | **absent** | No data model, no route. |
| 11 Career Hub | **absent** | No data model, no route. |
| 12 User dashboard | **partial** | Overview + 6 sub-pages work with real data. Missing: notebooks, models, opportunities, saved items, AI usage, achievements. |
| 13 Administration | **partial** | 7 sections work. Missing: role-scoped permissions beyond admin/super_admin, instructor role, AI monitoring, config, audit log search. |
| 14 Notifications | **partial** | Table, page, unread count work. Missing: preferences, real-time, most event types. |
| 15 Search & discovery | **partial** | Per-page `ilike` filters only. No unified search, no full-text index, no cross-entity results. |
| 16 Security & performance | **partial** | RLS on every table, audit log, rate limiting present. Gaps S1–S7, no FTS, no pagination on some admin lists. |

---

## 6. Proposed migrations (all additive and reversible)

| File | Purpose | Effect on existing records |
|---|---|---|
| `0011_certificate_duplicate_guard.sql` | Mirror of the live `certificate_duplicate_guard` migration (local/live parity). | None. |
| `0012_rls_correlation_fixes.sql` | Fix D3 and D4 by replacing two policies each. | None — policy text only. |
| `0013_trusted_writes_and_role_guard.sql` | Introduce a trusted-write flag so the protection triggers stop cancelling legitimate `SECURITY DEFINER` writes (D1, D2); close D5 with a `set_user_role` RPC; close D7. | None — function and policy text only. |
| `0014_storage_policy_scoping.sql` | Scope storage policies per bucket and per user namespace; add staff read for `ground-truth` (D6). | None — policy text only. |
| `0015_dataset_repository_features.sql` | New tables: `dataset_tags`, `dataset_bookmarks`, `dataset_ratings`, `dataset_reviews`, `dataset_versions`. New columns on `datasets`: `published_at`, `publisher`, `version`, `updated_note`. | Additive only; existing rows keep their values, `version` defaults to 1. |
| `0016_reputation_ledger.sql` | New table `reputation_ledger` (append-only, unique per source event) and a server-side `award_points` that only accepts ledger-backed awards. | Additive. Existing `profiles.points` values are preserved and become the opening balance. |
| `0017_profile_privacy_and_portfolio.sql` | New tables `profile_experience`, `profile_education`, `profile_links`, `profile_settings`. | Additive. |
| `0018_notifications_preferences.sql` | New table `notification_preferences`; trigger to fan out on real events. | Additive. |
| `0019_search_index.sql` | `tsvector` columns + GIN indexes and a `search_all()` RPC for unified search (Module 15). | Additive; backfills existing rows. |
| `0020_ai_lab.sql` | Tables `ai_conversations`, `ai_messages`, `ai_uploads`, `ai_usage_events`. | Additive. |
| `0021_notebooks_models_opportunities_explorer.sql` | Tables for Modules 8–11 (`notebooks`, `models`, `model_releases`, `opportunities`, `explorer_indicators`). | Additive. |

Every migration is written to be replayable on a fresh database and to leave
existing rows untouched. No migration drops or rewrites user data.

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Fixing D1/D2 naively re-enables the `award_points` self-award exploit (S2). | Introduce the trusted-write flag and a ledger-backed `award_points` in the same migration, and test all three roles before releasing. |
| Changing storage policies could lock out the competition upload flow. | Scope by bucket *and* preserve the existing `<user-id>/…` namespace convention; re-test upload, download and scoring afterwards. |
| Replacing policies wholesale could silently widen access. | Every new policy is diffed against the old one and exercised as `anon`, `authenticated` (member) and `authenticated` (admin). |
| The public `datasets` bucket exposes pending uploads (S6). | Move dataset files to a private bucket path and serve them through a signed route, or keep the bucket public but serve pending files through a gated URL. |
| Adding 20+ tables raises migration risk. | One migration per module, each applied and tested before the next. |

---

## 8. Phased plan

**Phase 1 — Audit.** This document. ✅

**Phase 2 — Repair and harden (in progress).**
1. `0011`–`0014`: RLS correlation fixes, trusted writes, role guard, storage scoping, quiz hardening.
2. Real dataset repository: tags, bookmarks, ratings, reviews, versions, working downloads, preview metadata, dataset playground.
3. Working reputation ledger with visible, transparent rules.
4. Profiles: education, experience, portfolio links, privacy settings, visibility controls.
5. Dashboard: unified view over real records.
6. Administration: role-scoped sections, server-side actions, service-role audit writes.
7. Notification preferences and real event triggers.

**Phase 3 — Competitions, LMS depth, projects, community, notifications.**

**Phase 4 — AI Lab and Nigeria Data Explorer.**

**Phase 5 — Notebooks, Model Hub, Career Hub** (notebooks stay disabled until an
isolated execution service is deployed and verified).

**Phase 6 — Functional, integration, security, mobile and performance testing.**

---

## 9. Verification method used in this audit

Every defect above was reproduced by executing SQL against the live database
under simulated `anon` and `authenticated` roles with a temporary account, and
the account and all its rows were removed afterwards. Residue checks confirmed
`0` test profiles, `0` test users, `0` quiz attempts and `0` certificates, and
the live dataset counters were restored to their prior values.
