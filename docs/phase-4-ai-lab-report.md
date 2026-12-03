# SYNTRIX Phase 4 — AI Lab

Branch: `arena/758dedc9-syntrix` · Base: `main@3bfac05` · Migration: `0029_ai_lab_phase4.sql`
Live project: `rtxugsvtfyzbhczufdcl` (same Supabase project as Phases 1–3)

The AI Lab is an analytical workspace, not a chat wrapper. Every number a
member sees is produced by SYNTRIX code from a file they own; the language model
plans, explains and writes prose around those computed values. Where the model
is unavailable, the deterministic tools keep working and the UI says exactly
what is missing instead of inventing an answer.

---

## 1. What existed before this phase

Phase 1–3 delivered authentication and profiles, the dataset repository with
storage and export, the learning platform with a Python evaluation sandbox, and
an OpenRouter-backed single-shot assistant at `/ai` with `ai_usage` quotas.
Phase 4 reuses all of it: the Supabase project, `auth`, RLS patterns, the
`ai_usage` table (extended, never duplicated), the sandbox service, the
analysis helpers in `src/lib/analysis.ts` (correlation, histogram, box plots),
CSV/XLSX export helpers, and the green-and-white design system.

Nothing in Phases 1–3 was rebuilt. The only edits to existing screens are
additive links (see §11).

## 2. Database changes — `supabase/migrations/0029_ai_lab_phase4.sql`

Applied to the live project in batched statements; the file is the record of
what exists. 13 tables, all with RLS enabled:

| Table | Purpose |
| --- | --- |
| `ai_workspaces` | One private workspace per member (`ensure_ai_workspace()` is idempotent and `security definer`). |
| `ai_datasets` | Uploaded/imported working datasets: storage path, checksum, row/column counts, column profile, preview, licence reference. Unique `(profile_id, checksum)` prevents duplicate imports. |
| `ai_conversations` | Chat threads per tool with dataset and model attached. |
| `ai_messages` | Persisted turns with model, prompt/completion tokens and metadata. |
| `ai_analyses` | Saved computed results (profile, plan, output, interpretation flag). |
| `ai_charts` | Chart specs built from computed series. |
| `ai_reports` | Report title, summary, sections, status, share token + `is_public`. |
| `ai_report_versions` | Immutable snapshots written on every save/finalise. |
| `ai_saved_code` | Python/SQL snippets with language and last-run status. |
| `ai_executions` | Sandbox runs (language, code, stdout/stderr, duration, status). |
| `research_projects` | Title, question, objectives, status. |
| `research_notes` | Notes/questions/methods/literature/output/source links, optional `source_url`. |
| `ai_usage` | Extended with `tool`, `status`, `latency_ms`, `cost_usd`, `conversation_id`. This is the single usage ledger for `/ai` and `/ai-lab`. |

Storage: private bucket **`ai-datasets`** (50 MB ceiling, CSV/TSV/plain/XLS/XLSX MIME
types). Object paths are `<uid>/<dataset-id>/<file>`, and four policies
(SELECT/INSERT/UPDATE/DELETE) require `folder[1] = auth.uid()`.

Foreign keys: deleting a dataset cascades its analyses and charts, removes the
stored object, and leaves reports intact (`dataset_id` → `SET NULL`) because a
report is a snapshot of computed text. Deleting a report cascades its versions.

## 3. Access control — verified against the live database

Every table has `relrowsecurity = true` with `<table>_own` policies keyed on
`profile_id = auth.uid()`. Verified inside a rolled-back transaction on the live
database by switching `role` and `request.jwt.claims`:

| Check | Result |
| --- | --- |
| Owner reads own datasets / reports | 1 / 1 |
| Another authenticated user reads owner's datasets | **0** |
| Another authenticated user reads owner's analyses | **0** |
| Another user inserts a dataset for the owner | **denied 42501** |
| Another user deletes or updates owner rows | **0 rows affected** |
| Another user reads a private report | **0** |
| Another user reads a published report | **1** (by design, `ai_reports_public_read`) |
| `anon` reads datasets | **denied 42501** |
| `anon` reads a published report by token | **1** |
| `anon` reads unpublished reports | **0** |
| `ensure_ai_workspace()` called twice | same workspace id |

Cross-user isolation therefore holds for datasets, analyses, charts, reports,
notes, code, executions and messages (messages inherit conversation ownership
through a `security definer` policy). The public report viewer
(`/reports/[token]`) can only ever see `is_public = true` rows.

## 4. Application surface

### UI (all under `/ai-lab`, added to `ACCOUNT_PATH_PREFIXES` and the dashboard nav)

| Route | Content |
| --- | --- |
| `/ai-lab` | Overview: real counts of datasets, analyses, reports, notes, executions, today's requests; tool cards. |
| `/ai-lab/datasets` | Upload CSV/TSV/TXT/XLSX/XLS (25 MB), profile panel (types, missing, duplicates, numeric ranges), preview table, import from the repository (`?import=<id>`), delete (file + cascades). |
| `/ai-lab/analyst` | Ask questions about a dataset; the server plans an analysis, the engine computes it, the answer and saved analysis contain the numbers. |
| `/ai-lab/statistics` | 12 deterministic methods with per-method column pickers, group level, alpha/CI controls and an optional AI interpretation toggle. |
| `/ai-lab/visualisation` | Prompt → validated chart spec → inline SVG chart; save, rename, delete, PNG/SVG export. |
| `/ai-lab/python` | Sandbox badge, chat, line-numbered editor, run, save snippet, snippet history. |
| `/ai-lab/sql` | Same workbench with read-only SQL against the dataset snapshot. |
| `/ai-lab/research` | Projects sidebar, status, notes CRUD, methodology chat grounded in the project; explicit "no invented citations" notice. |
| `/ai-lab/reports` | Generate from selected analyses, edit sections, save/finalise, version history, share link, PDF (client jsPDF), DOCX/Markdown (server). |
| `/ai-lab/library` | Saved analyses, charts and code with links back to their tools. |
| `/ai-lab/usage` | Per-day requests, tokens, cost, latency and per-tool breakdown from `ai_usage`. |
| `/reports/[token]` | Public, read-only shared report; `notFound()` for anything private. |

`src/app/ai/page.tsx` (Phase 2 assistant) is retained and now links to the AI
Lab; there is no route collision because the workspace lives at `/ai-lab`.

### API (`runtime = "nodejs"`, `dynamic = "force-dynamic"`, `maxDuration = 60`)

```
POST/GET      /api/ai/lab/datasets            upload + list
GET/DELETE    /api/ai/lab/datasets/[id]
POST          /api/ai/lab/datasets/import     repository dataset → private copy
POST          /api/ai/lab/analyse             plan + compute + optional interpretation
POST          /api/ai/lab/statistics          deterministic tests only
POST/GET      /api/ai/lab/charts              prompt → validated spec; saved charts
PATCH/DELETE  /api/ai/lab/charts/[id]
POST          /api/ai/lab/chat                SSE stream, persistence, usage
GET           /api/ai/lab/conversations       history
GET/DELETE    /api/ai/lab/conversations/[id]
POST/GET      /api/ai/lab/code                save snippet
PATCH/DELETE  /api/ai/lab/code/[id]
POST          /api/ai/lab/execute             Python/SQL via sandbox
POST/GET      /api/ai/lab/reports             generate/list
GET/PATCH/DELETE /api/ai/lab/reports/[id]     detail, save/finalise/share, delete
GET           /api/ai/lab/reports/[id]/export  ?format=md|docx
POST/GET      /api/ai/lab/research/projects   + /[id] PATCH/DELETE
POST/GET      /api/ai/lab/research/notes      + /[id] PATCH/DELETE
GET/PATCH/DELETE /api/ai/lab/analyses/[id]    library actions
GET           /api/ai/lab/usage               ledger summary
```

Every handler authenticates with the Supabase server client (session cookies)
and scopes queries by `profile_id`. State-changing handlers validate their body
and are rate-limited per user (for example chat 15/min, imports 10/min); every
success response is backed by a database row or a sandbox result.

## 5. Computation engine — `src/lib/ai/`

* `stats.ts` — normal/t/chi-square/F distributions without dependencies,
  descriptive statistics, Welch and paired t-tests, one-way ANOVA, chi-square
  independence, Pearson/Spearman correlation with Fisher CI, simple and multiple
  OLS with standard errors/p-values/R², Jarque–Bera, IQR outliers, confidence
  intervals and assumption checks. Every function returns the statistic, df,
  p-value, effect size and the sample sizes used.
* `dataset.ts` — CSV/TSV parser, ExcelJS (`.xlsx`) and `@e965/xlsx` (legacy
  `.xls`) readers, type coercion, profiling (kind, missing, unique, numeric
  summaries, top categories), preview rows, duplicate-row count, CSV framing.
* `engine.ts` — executes an `AnalysisPlan` (`profile`, `describe`, `group`,
  `correlation`, `test`, `regression`, `frequency`, `timeseries`) against a
  stored dataset and returns tables, chart-ready series and a plain-language
  interpretation of the computed values.
* `plans.ts` — analysis/chart/report plan schemas and the per-tool system
  prompts (Python, SQL, research) that forbid inventing results.
* `lab.ts` — workspace/session helpers, quota reads, usage recording, dataset
  storage, error type.
* `report-export.ts` — Markdown and DOCX (native OOXML in a zip, no dependency)
  builders.
* `openrouter.ts` — server-side chat/JSON/stream calls, token+cost extraction,
  retry on 429/5xx, timeouts, model allowlist.
* `sandbox.ts` — typed client for the Python service.

Determinism boundary: `POST /statistics` never calls a model. `POST /analyse`
computes first, persists the computed output, and only then may ask the model to
interpret the numbers that already exist. The interpretation is stored separately
from the computation, so a result can be re-displayed with the model disabled.

## 6. AI orchestration

* Provider: OpenRouter, server-side only (`OPENROUTER_API_KEY`). The browser
  never receives a key; all calls run in Node route handlers.
* Default model: `OPENROUTER_MODEL` (fallback `meta-llama/llama-3.1-70b-instruct`).
  Selectable: Llama 3.1/3.3 70B, GPT-4o mini, Claude 3.5 Sonnet, Gemini 1.5
  Flash, DeepSeek Chat, Qwen 2.5 72B. `OPENROUTER_ALLOWED_MODELS` (comma
  separated) narrows the list for a deployment; unknown ids fall back to the
  default instead of erroring.
* Streaming: `/api/ai/lab/chat` streams SSE (`start`, `delta`, `done`, `error`),
  persists both turns with `prompt_tokens`, `completion_tokens`, model, latency
  and cost, and records one `ai_usage` row per request (ok or error).
* Quotas: `OPENROUTER_DAILY_REQUEST_LIMIT` (default 60/day for the lab, 20 for
  the classic assistant) counted from `ai_usage` for the Africa/Lagos day; plus
  an in-memory per-minute rate limit per route.
* Failure honesty: missing key, provider error, model refusal and timeouts are
  returned as explicit errors; no canned fallback text.

## 7. Python and SQL sandbox

Service: `python/evaluation-service` (FastAPI). It is a separate deployment and
must never run inside the Next.js process.

* `POST /run` — Phase 3 coding exercises (`{code, tests[]}`).
* `POST /execute` — AI Lab Python assistant (`{code, tests[], csv?}`); the
  selected dataset is passed as CSV (at most 20,000 rows) and mounted read-only
  as `dataset.csv` for pandas.
* `POST /sql` — read-only SQLite over the dataset snapshot
  (`{columns, rows, sql, max_rows}`), executed by `sql_sandbox.py`:
  SELECT/WITH only, regex pre-checks (no PRAGMA/ATTACH/DETACH, no multiple
  statements, no writes), `set_authorizer` denying anything but read/select after
  the fixture is built, 5 s timeout, 200 result rows, 20,000 input rows,
  200 columns.
* Authentication: `x-syntrix-token: SYNTRIX_EVAL_TOKEN`; missing configuration
  makes the UI display "sandbox not configured" instead of pretending to run.
* Deployment flags that are part of the model: `--network=none`, `--read-only`,
  `--tmpfs /tmp`, `--memory=1g`, `--cpus=1`, unprivileged uid 10001, `python -I`
  for child interpreters, `MPLBACKEND=Agg`.
* Persistence: every run is stored in `ai_executions` (language, code, stdout,
  stderr, duration, status) and is visible in `/ai-lab/library`.

Verified locally with 8 unit tests (`python/tests/test_sql_sandbox.py`) covering
aggregation, row limits, CTEs, writes, pragma/attach, multi-statement input,
unknown columns and oversized input, plus `ast.parse` validation of `main.py`.

## 8. Reports, export and sharing

Generation takes saved analyses the member selects; the prompt receives only
those computed outputs and must return the required section schema
(`reportPlanSchema`), whose sections are stored verbatim. Sections are editable;
saving writes a version row and finalising locks `status = final`. Export:

* Markdown and DOCX — server-side, exact stored content (`reportToMarkdown`,
  `reportToDocx`).
* PDF — client-side `jsPDF` (dynamic import, so it never enters the main bundle):
  the browser prints what is on screen; no server-side PDF renderer is claimed.
* Share — toggle sets `is_public` and a random `share_token`; the link
  `/reports/<token>` is public read-only, and disabling the toggle makes it 404.

## 9. Research safeguards

Projects hold a question, objectives and status; notes are typed
(`question`/`method`/`literature`/`output`/`source`). The assistant is given the
project context and is instructed never to invent citations or DOIs; the UI
repeats that instruction and tells members to verify every source in Google
Scholar, AJOL or the publisher. AI replies are never auto-saved as sources, so
an AI suggestion cannot be mistaken for verified literature.

## 10. Cross-module integration

* Repository dataset page → **Analyse with AI Lab** (`/ai-lab/datasets?import=…`).
* Competition dataset card → import link.
* Learning exercises → link to the Python assistant.
* Dashboard nav → **AI Lab** tab; `/ai` links to the lab.
* Datasets imported from the repository keep their licence/source by reference
  and are never modified in place.

## 11. Verification performed

* `npx tsc --noEmit` — exit 0.
* `npm run build` — success; all `/ai-lab/*`, `/api/ai/lab/*` and
  `/reports/[token]` routes emitted (`/ai-lab/datasets` 7.4 kB, reports 8.6 kB,
  research 6.2 kB, visualisation 5.5 kB, analyst 3.9 kB, statistics 3.5 kB).
* `npm test` — **169 tests, 42 suites, 169 pass, 0 fail**. `tests/ai-lab.test.ts`
  covers distributions (including the 95% critical value), descriptive and
  inferential statistics (Welch t vs hand calculation, paired t, ANOVA,
  chi-square, multiple regression against known coefficients, correlation and
  Fisher CI, Jarque–Bera, IQR), the plan engine, CSV parsing/profiling/export,
  legacy `.xls` ingestion from a real BIFF fixture, chart and report plan
  validation, model allowlisting, Markdown/DOCX output and upload validation.
* `python3 -m unittest discover -s python/tests` — 8 pass.
* Live RLS matrix — table in §3 (rolled back, no test rows persisted).
* Live schema — 13 `ai_*` tables, RLS enabled, policies present, bucket
  `ai-datasets` private with matching MIME types and 4 folder-scoped policies.
* Production server smoke test: `/ai-lab*` → 307 to login when signed out;
  `/api/ai/lab/*` → 401 JSON; `/reports/<unknown>` → 404.
* Mobile: lab tabs scroll horizontally, preview/profile tables sit in
  `overflow-x-auto` containers, forms stack at `sm`, editors use `text-xs`
  monospace and full width.

## 12. Manual checklist (needs the two external services)

1. Set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`), restart.
2. Sign in → `/ai-lab/datasets` → upload a CSV → verify profile/preview, delete it
   and confirm the storage object is gone.
3. Import an approved repository dataset → run a statistics test → confirm the
   statistic/p-value match the same computation in Python/SciPy.
4. Ask the analyst a question → saved analysis contains computed numbers; the
   interpretation is labelled as commentary.
5. Deploy the Python service (`SYNTRIX_EVAL_TOKEN`, `PYTHON_EXECUTION_URL`) →
   run Python and SQL, confirm blocked writes and the row limit.
6. Generate a report from two analyses → export Markdown/DOCX/PDF → toggle
   sharing, open the public link in a private window, unshare and confirm 404.

## 13. Outstanding infrastructure (precise)

| Dependency | State | Effect when missing |
| --- | --- | --- |
| `OPENROUTER_API_KEY` (+ optional `OPENROUTER_MODEL`, `OPENROUTER_ALLOWED_MODELS`) | **Not configured in the deployed environment** | Chat, interpretations and report generation return "AI service is not configured"; uploads, profiling, statistics, charts and exports continue to work. |
| OpenRouter account model access | Depends on the account | The provider's error is surfaced; no silent model switch. |
| `PYTHON_EXECUTION_URL` + `SYNTRIX_EVAL_TOKEN` | **Service not deployed** | Python and SQL pages show the sandbox as unavailable; typing code is possible but running is refused. Nothing is executed in the web process. |
| Sandbox host with Docker limits | **Not provisioned** | `/execute` and `/sql` cannot be reached until `python/evaluation-service` is deployed with the documented flags. |
| `OPENROUTER_DAILY_REQUEST_LIMIT` | Defaults to 60 | Quota enforced from `ai_usage`. |

## 14. Known limitations

* Analysis uses the first populated worksheet of a workbook; other sheets are
  ignored (documented in the UI).
* `.xls` support reads values and cached formula results via the maintained
  `@e965/xlsx` fork; formatting, macros and BIFF encryption are not interpreted.
* 25 MB per file; 50,000 rows profiled in memory; 20,000 rows handed to the
  sandbox; 500 chart points.
* SQL runs on SQLite over the dataset snapshot, not on the application's
  PostgreSQL; it is read-only and capped at 200 returned rows.
* Charts are client-rendered SVG; PNG export is a canvas rasterisation, so
  vector-perfect output is SVG only.
* PDF is produced in the browser by `jsPDF`; server-side PDF rendering is not
  claimed.
* Usage cost comes from OpenRouter's `usage.cost`; free models report zero.
* Report versions are snapshots without a diff viewer.
* The research assistant does not browse literature; sources must be supplied
  and verified by the member.

## 15. Files of record

```
supabase/migrations/0029_ai_lab_phase4.sql
src/lib/ai/{stats,dataset,engine,plans,lab,openrouter,sandbox,report-export}.ts
src/app/api/ai/lab/**                    (23 route files)
src/app/ai-lab/**                        (11 pages + layout)
src/app/reports/[token]/page.tsx
src/components/ai-lab/**                 (14 components)
python/evaluation-service/{main.py,sql_sandbox.py,Dockerfile}
python/tests/test_sql_sandbox.py
tests/ai-lab.test.ts, tests/fixtures/legacy-sales.xls
docs/phase-4-ai-lab-report.md
```
