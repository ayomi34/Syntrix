# SYNTRIX — Where Data Meets Discovery.

**Nigeria's data science, AI and research ecosystem.** A production-grade
platform bringing Nigerian analysts, data scientists, AI developers, students,
researchers, lecturers, startups and institutions onto one place: real datasets,
serious competitions, structured learning and a professional community.

Built with Next.js (TypeScript) + Tailwind CSS + shadcn-style UI + Supabase
(PostgreSQL, Auth, Storage, Row Level Security), deployable on Vercel.

---

## 1. Quick start

```bash
# 1. Install dependencies (Node 18.17+)
npm install

# 2. Configure environment
cp .env.example .env.local
# Fill in the Supabase values (see section 3)

# 3. Create the database schema
#    Run the SQL files in supabase/migrations/ IN ORDER in the Supabase SQL
#    editor, or with the Supabase CLI:
#      supabase db push
#    0001_schema.sql   tables, triggers, functions, leaderboard
#    0002_rls.sql      row-level security + storage buckets/policies
#    0003_seed_datasets.sql   dataset catalogue (real sources, no data values)
#    0004_seed_learning.sql   learning centre curricula

# 4. Run the platform
npm run dev        # http://localhost:3000
npm run build      # production build
npm run start      # production server
```

Without Supabase credentials the app still runs and clearly marks every
dependency as "not configured" — it never fakes data.

## 2. Feature map

| Area | Route | What works |
|---|---|---|
| Home | `/` | Live platform counts from the database, category browse |
| Auth | `/login` `/signup` `/forgot-password` `/update-password` | Supabase Auth (email + password, PKCE), Nigerian profile fields, auto profile provisioning via DB trigger |
| Datasets | `/datasets`, `/datasets/[slug]`, `/datasets/new` | Search/filter by category/source, upload with validation, CSV metadata capture (columns + rows), moderation queue, real download/view counters |
| Competitions | `/competitions`, `/competitions/[slug]`, `/submit`, `/leaderboard`, `/new` | Individual & team registration, secure submissions, **automated scoring engine** (8 metrics), ground-truth upload (service role only), live leaderboard honouring metric direction |
| Learning | `/learning`, `/learning/[slug]` | 11 courses, 33 modules, 66 lessons with real content and knowledge checks, enrolment, per-lesson progress, certificates at 100% completion |
| Community | `/community`, `/community/[id]`, `/community/new` | Posts by category, upvoting, comments, moderation hooks |
| Projects | `/projects`, `/projects/[slug]`, `/projects/new` | Portfolio projects with tags, repo/demo links, public/private |
| People | `/people`, `/people/[username]` | Directory filters (country/state/skill), public profiles, follow system, achievements |
| Organisations | `/organisations`, `/organisations/[slug]`, `/organisations/new` | 9 categories, verification workflow (pending → verified), verified badge semantics |
| Dashboard | `/dashboard/*` | Overview (welcome, profile readiness, KPI strip, active learning, activity, reputation — no inbox panel), profile editor, my datasets/competitions/projects/learning, settings |
| Admin | `/admin/*` | Analytics, user role management, organisation verification, dataset moderation, competition oversight, report queue, announcements — all audit-logged |
| AI assistant | `/ai` | OpenRouter integration via server proxy, per-user daily quota, honest unconfigured state |
| Certificates | `/certificates/[code]` | Public verification pages, print-to-PDF |
| API | `/api/submissions`, `/api/ai`, `/api/payments/initialize`, `/api/health`, `/api/competitions/[id]/ground-truth` | Scoring, AI proxy, payment architecture, health/status |
| Python infra | `python/evaluation-service` | Standalone FastAPI scoring/sandbox service (separate deployment) |

## 3. Environment configuration

See `.env.example`. Summary:

| Variable | Purpose | Required |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (browser safe) | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** privileged key (scoring, ground truth) | For scoring |
| `OPENROUTER_API_KEY` | AI assistant | Optional |
| `OPENROUTER_MODEL` | Provider-abstracted model id | Optional |
| `PAYSTACK_SECRET_KEY` / `FLUTTERWAVE_SECRET_KEY` | Payment providers | Optional (not activated) |
| `NEXT_PUBLIC_PAYMENTS_ENABLED` | Explicit payments activation switch | Default off |
| `PYTHON_EXECUTION_URL` | Standalone Python service | Optional |

**Security invariants**

* The service-role key is never sent to the browser, never prefixed
  `NEXT_PUBLIC_`, and used only in server routes.
* Every table has row-level security; privileged columns (roles, verification,
  moderation status, scores) are locked by triggers — only staff or the service
  role can change them.
* The `ground-truth` storage bucket has **no user policies at all**.
* File validation (type, size) runs client-side for fast feedback and server-side
  before scoring. Rate limiting guards auth, submissions, AI and payments.
* Every administrative action is written to `audit_logs`.

## 4. Nigerian localisation

* Country default **Nigeria**; all **36 states + FCT** in every state selector.
* Currency **Nigerian Naira (NGN / ₦)** everywhere prices appear.
* Dates **DD/MM/YYYY**; time zone **Africa/Lagos**; phone format **+234**.
* Android-first responsive layout, bandwidth-conscious pages, native selects
  (system pickers on mobile), no heavy animation, no emoji — Lucide vector icons
  only.
* International users register with their own country and region.

## 5. Dataset catalogue policy

Seed entries (`0003_seed_datasets.sql`) are **catalogue records only**: verified
references to real publishers (NBS, CBN, NPC, NiMet, NCC, NERC, FRSC, NUPRC,
NEMA, UBEC, TETFund, JAMB, WAEC/NECO, EFInA, FEWS NET, FAO, World Bank, UNICEF,
WHO, DHS). They contain **no statistics and no data values** — only source
attribution, coverage and methodology descriptions. Licences are stated as the
publisher's terms; SYNTRIX never re-licenses third-party data and never claims
institutional partnership.

## 6. Competition scoring engine

* Submissions: CSV `id, prediction`. Ground truth: CSV `id, target`, stored in a
  private bucket readable only with the service role.
* Metrics: RMSE, MAE, MSE, MAPE, R², accuracy, F1, AUC-ROC — implemented in
  TypeScript (`src/lib/scoring.ts`) and mirrored in Python
  (`python/evaluation-service/main.py`) with identical semantics.
* Validation before scoring: structure, row coverage by id, numeric values.
  Failures return precise, actionable messages and are stored on the submission.
* Leaderboards compute the best scored submission per participant, ordered by
  the metric's direction (`competition_leaderboard()` SQL function).

## 7. Payments — prepared, not activated

`src/lib/payments/providers.ts` contains Paystack and Flutterwave adapters and
the order ledger (`payment_orders`). **No charge can occur** until a verified
provider account exists, credentials are configured, sandbox testing is complete
and `NEXT_PUBLIC_PAYMENTS_ENABLED=true` is set deliberately. Until then
`/api/payments/initialize` returns `501 not_activated` with an explanation.

## 8. External dependencies not yet configured

Honest status of everything the platform reports rather than fakes:

* **Supabase project** — required for auth/database/storage. Add credentials and
  run the migrations.
* **OpenRouter key** — optional; the AI assistant reports "not configured".
* **Payment providers** — intentionally disabled (see §7).
* **Python execution service** — deploy `python/evaluation-service` separately for
  sandboxed code execution at scale.

## 9. Project structure

```
syntrix/
  src/
    app/                 routes (App Router): pages + API routes
    components/          ui/ (design system), layout/, feature components
    lib/                 supabase clients, auth, validation, scoring, payments,
                         ai abstraction, formatting (NGN/DD-MM-YYYY), rate limiting
  supabase/migrations/   schema → RLS → seed datasets → seed learning
  python/                standalone evaluation/sandbox service
```

## 10. Design system — green and white, mobile first

The interface follows a Kaggle-inspired layout language rebuilt on a single
colour family: **brand green (`#20BE70`) on white**, with a desaturated
green-grey neutral ramp for text, borders and surfaces.

* **Two colours, strictly.** The interface renders in **brand green and white
  only**. `tailwind.config.ts` maps every other hue (red, rose, amber, yellow,
  orange, sky, blue, cyan, teal, indigo, violet, purple, pink, lime) onto the
  green ramp, and the neutral ramp is green-tinted ink rather than grey, so
  no screen can render yellow, light blue, red or grey. Even the box shadows
  are green-tinted. Destructive actions and validation errors use the deepest
  green instead of red.
* **Tokens.** CSS variables in `src/app/globals.css` mirror the palette
  (`--primary`, `--ring`, `--border`, `--radius: 0.625rem`).
* **Type.** Inter (Poppins kept as a fallback) with a fluid heading scale —
  `text-display` (hero, `clamp(2.25rem, 6.6vw, 4.5rem)`), `text-headline`
  (section headings, `clamp(1.75rem, 3.6vw, 2.75rem)`), `text-title`
  (card headings) and `text-lead` (supporting paragraphs). Sizes scale
  continuously between a 360px phone and a wide desktop, so no breakpoint
  ever causes a jump in the type scale.
* **Surfaces.** White cards, hairline borders, a soft shadow on rest and a
  lift + green border on hover.
* **Navigation.** A slim white header with a green active underline, an inline
  search field on wide screens and a slide-down panel on phones. There is no
  fixed bottom tab bar: pages own their little navigation. Signed-in members
  have exactly **one** phone menu — the header avatar menu, which carries the
  account destinations plus the public sections; the sidebar rail is desktop
  only and no menu button is shown beside the avatar. Visitors who are not
  signed in keep the menu (☰) button, since they have no account menu.
* **Discovery pages.** A sticky filter rail on desktop
  (`src/components/datasets/dataset-filters.tsx`) that becomes a bottom sheet
  on phones, plus Kaggle-style underline tabs for status and level filters.
* **Responsive rules.** 44px minimum touch targets, horizontally scrollable
  tab and chip rows, tables that scroll instead of overflowing, and safe-area
  padding for notched phones. Below 640px the small desktop type scale is
  lifted (10px → 11.5px, 11px → 12.5px, 13px → 14px) so nothing needs a
  pinch-zoom, long tokens wrap, and media is capped at the card width — no page
  can render wider than the phone viewport.
* **Footers.** The full marketing directory renders on the landing page only;
  other public pages close with the slim legal bar
  (`src/components/layout/slim-footer.tsx`) and the signed-in area keeps its
  own `AccountFooter`.

### 10.1 Landing page — Kaggle structure, SYNTRIX content

`src/app/page.tsx` reproduces the current Kaggle homepage flow, section for
section, with every word, dataset, brand and action belonging to SYNTRIX:

1. **Hero** (`src/components/landing/hero.tsx`) — audience switcher (data
   seekers / benchmark builders / AI practitioners / competition setters), one
   large headline, a full-width search field, a primary and secondary action,
   a horizontally scrolling "Live now" competition rail and a layered green
   SVG ridge backdrop.
2. **Trusted publishers band** (`source-marquee.tsx`) — a seamless scrolling
   row of Nigerian data publishers (NBS, CBN, NPC, NiMet …), with the live
   repository sources taking precedence when the database has rows.
3. **Featured datasets** (`dataset-showcase.tsx`) — underline tabs for *Most
   downloaded*, *Recently added* and *Catalogue entries*, each with its count,
   over a responsive card grid; falls back to topic tiles when a tab is empty.
4. **Competitions** — open competitions in a snap-scrolling rail, with a
   themed empty state and a "host a competition" panel for organisations.
5. **Organisation CTA** — the green panel inviting institutions to publish a
   competition, with the four guarantees the platform actually makes.
6. **Platform totals and capabilities** — live counts (datasets, competitions,
   courses, members) plus six capability tiles.
7. **Learning** — published courses, or the course-track fallback.
8. **About** — the mission, three trust pillars and the Nigeria-first band.
9. **Footer** (`src/components/layout/site-footer.tsx`) — a Kaggle-style
   multi-column directory (Platform, Community, Contribute, Company, Legal)
   beside a brand column, and a slim bottom bar carrying the copyright,
   locale and social links.

Every section is server-rendered from Supabase, degrades honestly when the
database is not configured, and never invents a statistic.

## 11. Roadmap (as built)

* Phase 1 — branding, home, auth, profiles, dashboard, database ✅
* Phase 2 — dataset repository, upload, discovery, preview ✅
* Phase 3 — competitions, participation, submission engine, leaderboards ✅
* Phase 4 — projects, portfolios, community, notifications ✅
* Phase 5 — learning centre, AI assistant, Python execution infrastructure ✅
* Phase 6 — organisation accounts ✅, payments (architecture prepared), advanced
  analytics, production hardening — ongoing

---

**SYNTRIX — Where Data Meets Discovery.**
