# SYNTRIX 2.0 — Phase 2: Competitions

**Delivered:** 2026-12-03
**Repository:** `ayomi34/Syntrix` (branch `arena/4beec549-syntrix`, base `38f5487`)
**Backend:** Supabase project `rtxugsvtfyzbhczufdcl` (PostgreSQL 17.12)
**Live migrations:** 33, ending with `20261203202948` / `competitions_phase2_hardening`

This phase moves the competitions module from *the browser writes the tables*
to *the database decides*. Every rule that used to live in a React handler now
lives in the database, where a member cannot talk to it out of turn.

---

## 1. What was wrong

The competition tables were written directly from the browser:

- `supabase.from("competitions").insert(...)` from the creation form — with
  the slug, the state and the prize figure chosen in the browser.
- `supabase.from("competition_participants").insert(...)` to register.
- `supabase.from("teams").insert(...)` followed by a second insert into
  `team_members` and a third into `competition_participants` — three writes
  that could half-succeed, leaving a team with no leader or a competition
  entered by a team that does not exist.
- `supabase.from("competitions").update({ status })` to move a competition
  between states — no transition graph, no audit row.
- `supabase.from("submissions").insert(...)` to enter a competition — no
  check that the competition was open, that the deadline had not passed, or
  that the member was registered at all.

The row-level security policies that guarded these tables were written for a
world in which the browser was trusted with the shape of the data. Under the
new rules the policies had to change too, and the client had to change with
them.

---

## 2. The migration set

| File | Purpose |
|---|---|
| `supabase/migrations/0026_competitions_phase2.sql` | The competitions data model (prize tables, winners, certificates, archives), the member-facing RPCs, the RLS policies that close the direct-write paths, the workflow guards, and the audit trail. |
| `supabase/migrations/0027_competitions_phase2_hardening.sql` | The corrective pass: role-aware platform writes that survive a `SECURITY DEFINER` boundary, invoker-mode guards, the exactly-one-holder rule on wins, restrictive winner foreign keys, scoring admission, an audited submission RPC, and assertions that the guards cannot be quietly broken later. |

`0026` is additive and replayable on a fresh database. `0027` is the hardening
that the first live run of `0026` showed to be necessary; both are applied and
recorded in the live catalogue.

---

## 3. The write surface

Sixteen functions make up the competition API. Fourteen are `SECURITY
DEFINER` (they need to write rows the caller cannot write directly); the two
helpers that read the caller's identity are `SECURITY INVOKER` on purpose, so
they cannot be used as a blind spot.

| Function | Signature | What the database decides |
|---|---|---|
| `create_competition` | 16 arguments, ending in `comp_prizes jsonb` | The slug (readable, unique), the state, the metric direction, the prize table and the headline prize figure. |
| `register_competition` | `(comp_id uuid)` | Whether the competition may be entered: state, deadline, team-only competitions, one registration per member. |
| `unregister_competition` | `(comp_id uuid)` | Whether the member may still withdraw. |
| `create_competition_team` | `(comp_id uuid, team_name text)` | The team, its first member and the team's entry in the competition — written together, or not at all. |
| `join_competition_team` | `(team uuid)` | Team capacity, competition type, membership. |
| `leave_competition_team` | `(team uuid)` | That the member leaves, and that the team's own record survives. |
| `set_competition_status` | `(target uuid, new_status text, note text)` | The transition graph: a competition cannot jump from `open` to `completed`. Every change is audited and the participants are notified. |
| `set_competition_rules` | `(target uuid, new_participation_type text, new_max_team_size integer)` | That the rules may not change once the competition has entries. |
| `set_competition_prizes` | `(target uuid, prizes jsonb)` | The prize table, and that the headline figure is the total of the table. Only the organiser, or an administrator. |
| `announce_competition_winners` | `(target uuid, winners jsonb)` | That each prize goes to the entry that actually holds that place on the leaderboard. Awards the published winner and top-ten reputation, and issues a certificate to every member of a winning team. |
| `create_submission` | `(comp_id uuid, sub_file_path text, sub_file_name text, sub_file_size bigint)` | Which team the member belongs to, that the competition is open, that the deadline has not passed, that the member is registered, that the entry carries no score — and it writes the audit row. |
| `competition_leaderboard` | `(comp_id uuid)` | The leaderboard, in the direction the metric asks for, with a team's score being its best member score. |
| `my_competition_overview` | `()` | The participant's own competitions, places and prizes. |
| `profile_competition_results` | `(target_profile uuid)` | The public competition record of a member. |
| `is_platform_write` | `()` | Whether the current writer is the platform (service role) rather than a member. |
| `request_role` | `()` | The role of the current request, read from the JWT claims. |

---

## 4. The rules the database now enforces

| Rule | Mechanism |
|---|---|
| A member may not write a registration, a team, a membership or a competition row directly. | The insert/update policies on those tables are closed to members; the RPCs are the way in. |
| A member may not change a competition's state, metric, team leader or rules by writing to the table. | Guard triggers refuse the write; the state moves only through `set_competition_status`. |
| A member may not write their own score. | `submissions_protect_score` (`SECURITY INVOKER`) refuses a score from anyone but the platform. |
| An entry is admitted only by a registered member, only while the competition is open, only before the deadline, and never with a score attached. | `enforce_scoring_admission` and `enforce_competition_registration`. |
| A score is attached only while the competition can still be scored for, and only to a member who is still in the competition. | `submissions_scoring_admission`; the browser's scoring route re-checks the same three conditions so the member gets an honest message. |
| A win names exactly one holder — a profile or a team, never both and never neither. | A check constraint on `competition_winners`. |
| The holder of a win cannot be deleted while the win stands. | `ON DELETE RESTRICT` on the winner foreign keys. |
| A certificate must be backed by an announced winner. | `certificates_require_evidence`. |
| The published reputation rules are paid exactly once each: 20 for a scored entry, 60 for a place in the top ten, 150 for the win. | The ledger's one-award-per-source rule; ranks 2–10 are `competition_top_10`, rank 1 is `competition_winner`, and no placement bonus is paid outside the top ten. |

### The role boundary

A `SECURITY DEFINER` function reports its *owner* as the writer, so a guard
that asks "is this the platform?" would answer "no" for the platform's own
write and "yes" for a member's — exactly backwards. The guards therefore read
the request's role from the JWT claims (`request.jwt.claim.role` /
`request.jwt.claims`), which survive the definer boundary, and the guards
themselves are `SECURITY INVOKER` so that they cannot be used as a blind
spot. The live suite asserts this: no guard trigger that reads the platform
signal may be a definer function.

---

## 5. The browser changes

| File | Before | After |
|---|---|---|
| `src/app/competitions/new/competition-form.tsx` | Inserted a competition row, with a slug and a state of its own choosing. | Calls `create_competition` and reads the generated slug back. |
| `src/components/competitions/competition-actions.tsx` | Inserted a registration row; inserted a team, a membership and a registration as three separate writes; updated the status directly. | Calls `register_competition`, `create_competition_team` and `set_competition_status`. |
| `src/components/competitions/submission-form.tsx` | Inserted a submission row directly. | Calls `create_submission` after the file has been uploaded. |
| `src/app/api/submissions/route.ts` | Attached a score whenever the pipeline ran. | Refuses with an honest 409 when the competition is no longer accepting scores, when the entry was made after the deadline, or when the member has withdrawn — before the platform write is attempted. |

The ground-truth route was already service-role-only and is unchanged.

---

## 6. Verification

### 6.1 The live regression suite

`supabase/tests/phase2_competitions_regression.sql` — **73 checks, 73
passing, 0 failing**, self-cleaning.

```
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
  -f supabase/tests/phase2_competitions_regression.sql
```

The suite creates four temporary members and five temporary competitions,
exercises the module under `anon`, `authenticated` (member and organiser) and
the platform role, and removes everything it created. The residue report at
the end reads:

```
{"auth_users":0,"profiles":0,"competitions":0,"teams":0,"submissions":0,
 "certificates":0,"prizes":0,"winners":0,"reputation_ledger":0,
 "audit_logs":0,"notifications":0}
```

What the 73 checks cover:

| Section | Checks | What is proven |
|---|---|---|
| 1–12 | 12 | Registration, team creation and membership, entry through the database, and that the entries belong to the right team. |
| 13–23 | 11 | The browser's direct paths are closed: registration, team, membership, state, metric, leader, score, entry, and publication. |
| 24–29 | 6 | An entry is refused for an unregistered member, a closed competition, a passed deadline, a forged score, a pre-scored entry — and none of the refused rows exists. |
| 30–37 | 8 | The scoring rules, the entry reputation paid once, both leaderboard directions, a team's score being its best member score, and the counters. |
| 38–44 | 7 | The organiser's own limits: no winners while the competition is open, no jump in the transition graph, no rule change once there are entries, no prize table on someone else's competition. |
| 45–53 | 9 | The winners, the certificates (one per member of a winning team), the published reputation (150 for the win, 60 for the top ten), and the audit trail of the change of state. |
| 54–57 | 4 | A team keeps its record, its entries and its leaderboard place when its members leave. |
| 58–62 | 5 | The read side: the participant dashboard, the public profile, the prize for the place taken, and what an anonymous visitor may and may not read. |
| 63–70 | 8 | The shape of a win, that the holder of a win cannot be deleted, that an entry cannot be scored once the competition is withdrawn or once the member has left the team, that the score already attached is untouched, and that the guards can see the writer. |
| 71–73 | 3 | Publishing a competition the way the browser does, with its prize table. |

### 6.2 The rest of the build

- `npm run typecheck` — clean.
- `npm test` — 108 tests, 108 passing.
- Live catalogue — 33 migrations; the last is `competitions_phase2_hardening`.

### 6.3 The live database after the run

`0` competitions, `0` submissions, `0` certificates, `0` winners, `0`
reputation rows, `1` account (the real one). The suite leaves nothing behind.

---

## 7. What this phase does not cover

Stated plainly, so the next phase is not a surprise:

- **The Weekly SYNTRIX Challenge framework** — the series, its schedule and
  its rounds are not built. The competition model is ready for them.
- **The participant dashboard page.** `my_competition_overview()` returns the
  member's competitions, places and prizes, but no page reads it yet.
- **Submission history.** Entries are kept and are readable by their owner,
  but there is no history page.
- **Payouts.** The prize table is a record of what a place is worth; nothing
  pays it out.

---

## 8. How the migration is applied

The two migrations are plain SQL and are applied in order:

```
supabase db push
```

`0026` and `0027` are recorded in the live catalogue. The live catalogue ends
with `20261203202948` / `competitions_phase2_hardening`.
