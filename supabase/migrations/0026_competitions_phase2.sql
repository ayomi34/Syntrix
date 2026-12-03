-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Phase 2: competition prizes, winners, archives and the Weekly
-- SYNTRIX Challenge framework
--
-- What the Phase 2 audit found
-- -----------------------------
-- The competition tables existed and worked, but the platform could not
-- express the things a competition actually needs once it is live:
--
--   * Prizes were two loose columns on `competitions` (`prize_description`
--     and `prize_amount_ngn`). There was no prize *table*, so a competition
--     could not say "1st place ₦250,000, 2nd place ₦100,000".
--   * There were no winners. Nothing recorded who won, what they won, or
--     issued a certificate for it.
--   * `competitions.status` had no `archived` value, so a finished
--     competition could only be hidden by editing its row.
--   * There was no Weekly SYNTRIX Challenge framework: no series, no
--     schedule, no per-week challenges, no standings.
--   * Registration, team creation and the organiser's status switch all
--     happened in the browser. A member could write a registration row for
--     a closed competition, or a team with more members than the rules
--     allow, because the database was never asked.
--   * The leaderboard grouped submissions by member *and* team, so a team
--     whose three members all submitted appeared three times.
--   * The cached counters only ever went up, so they drifted out of step
--     with the rows they claimed to count.
--
-- What this migration adds
-- -------------------------
--   * `competition_prizes` — the prize table, with an explicit position and
--     a Naira amount per place.
--   * `competition_winners` — announced winners, tied to a prize and to the
--     certificate that proves it.
--   * `challenge_series` + `challenge_series_weeks` — the Weekly SYNTRIX
--     Challenge framework: a series identity, a schedule of weeks, and the
--     competition that runs each week.
--   * `certificates` gains the winner metadata (rank, prize, issuer).
--   * `competitions.status` gains `archived`.
--
-- And it moves the decisions into the database, following the pattern
-- migration `0018` established for administration:
--
--   * `create_competition` — the only way a competition is published. It
--     writes the competition and its prize table in one transaction.
--   * `set_competition_status` — the only way a competition changes state.
--     It enforces the transition graph, writes the audit row and notifies
--     the participants.
--   * `set_competition_prizes` — the only way a prize table is written.
--   * `announce_competition_winners` — the only way winners are recorded.
--     It checks each announced rank against the live leaderboard, so a
--     prize cannot be awarded to somebody who did not place.
--   * `register_competition`, `unregister_competition`,
--     `create_competition_team`, `join_competition_team`,
--     `leave_competition_team`, `remove_team_member` and
--     `transfer_team_leadership` — registration and team membership are
--     decided by the database, not the browser.
--   * `create_challenge_series`, `set_challenge_series_status` and
--     `upsert_challenge_week` — the Weekly Challenge framework is
--     administered through the database.
--
-- Read-side helpers: `challenge_series_standings` (points across the weeks
-- of a series) and `my_competition_overview` (everything the participant
-- dashboard needs for one member, in one round trip).
--
-- No existing row is modified. Every function is new; three functions are
-- replaced (`competition_leaderboard`, which now aggregates team
-- submissions per team instead of per member;
-- `profile_competition_results`, which now reports one row per
-- competition; and the certificate evidence trigger, which now insists a
-- competition certificate is backed by an announced winner).
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Archived competitions ────────────────────────────────────────────────
-- A finished competition is archived, not deleted: the leaderboard, the
-- prize table and the winner certificates stay readable.
alter table public.competitions
  drop constraint if exists competitions_status_check;

alter table public.competitions
  add constraint competitions_status_check
  check (status in ('draft','upcoming','open','closed','judging','completed','archived'));

alter table public.competitions
  add column if not exists winners_announced_at timestamptz;

alter table public.competitions
  add column if not exists winners_announced_by uuid
  references public.profiles (id) on delete set null;

-- ─── The Weekly SYNTRIX Challenge framework ───────────────────────────────
-- A series is the identity of a run of weekly challenges: its name, the
-- season it belongs to, and the window it covers.
create table if not exists public.challenge_series (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 120),
  slug text not null unique,
  description text,
  season integer not null default 1 check (season between 1 and 100),
  status text not null default 'draft'
    check (status in ('draft','active','completed','archived')),
  starts_on date,
  ends_on date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create index if not exists challenge_series_status_idx
  on public.challenge_series (status);

drop trigger if exists challenge_series_updated_at on public.challenge_series;
create trigger challenge_series_updated_at before update on public.challenge_series
  for each row execute function public.set_updated_at();

-- A week is one scheduled challenge inside a series. The competition that
-- runs it is attached here, so a week can be scheduled before its
-- competition exists.
create table if not exists public.challenge_series_weeks (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references public.challenge_series (id) on delete cascade,
  week_number integer not null check (week_number between 1 and 52),
  title text not null check (char_length(title) between 3 and 160),
  competition_id uuid references public.competitions (id) on delete set null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  prize_ngn numeric(14, 2) not null default 0 check (prize_ngn >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (series_id, week_number),
  check (closes_at > opens_at)
);

create index if not exists challenge_series_weeks_series_idx
  on public.challenge_series_weeks (series_id, week_number);

create index if not exists challenge_series_weeks_competition_idx
  on public.challenge_series_weeks (competition_id)
  where competition_id is not null;

drop trigger if exists challenge_series_weeks_updated_at on public.challenge_series_weeks;
create trigger challenge_series_weeks_updated_at before update on public.challenge_series_weeks
  for each row execute function public.set_updated_at();

-- ─── The prize table ──────────────────────────────────────────────────────
-- One row per place. `position` is the place (1 = first), `label` is how
-- the prize is written on the page, `amount_ngn` is the cash value in
-- Naira. A prize may have no cash amount (a trophy, a placement).
create table if not exists public.competition_prizes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  position integer not null check (position between 1 and 100),
  label text not null check (char_length(label) between 1 and 120),
  amount_ngn numeric(14, 2) not null default 0 check (amount_ngn >= 0),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competition_id, position)
);

create index if not exists competition_prizes_competition_idx
  on public.competition_prizes (competition_id, position);

drop trigger if exists competition_prizes_updated_at on public.competition_prizes;
create trigger competition_prizes_updated_at before update on public.competition_prizes
  for each row execute function public.set_updated_at();

-- ─── Winners ──────────────────────────────────────────────────────────────
-- A winner is a place in a competition: the participant (or team) that took
-- it and the prize it earned. The certificates that prove the place are
-- linked separately, because a team that wins receives one certificate per
-- member and a single column cannot hold them all.
create table if not exists public.competition_winners (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  prize_id uuid references public.competition_prizes (id) on delete set null,
  profile_id uuid references public.profiles (id) on delete set null,
  team_id uuid references public.teams (id) on delete set null,
  rank integer not null check (rank between 1 and 100),
  score numeric,
  announced_at timestamptz not null default now(),
  announced_by uuid references public.profiles (id) on delete set null,
  unique (competition_id, rank),
  check (profile_id is not null or team_id is not null)
);

create index if not exists competition_winners_competition_idx
  on public.competition_winners (competition_id, rank);

create index if not exists competition_winners_profile_idx
  on public.competition_winners (profile_id)
  where profile_id is not null;

create index if not exists competition_winners_team_idx
  on public.competition_winners (team_id)
  where team_id is not null;

-- ─── Certificates gain winner metadata ────────────────────────────────────
-- A course certificate still only says "completed". A competition
-- certificate says which place was taken and what it was worth.
alter table public.certificates
  add column if not exists rank integer check (rank is null or rank between 1 and 100);

alter table public.certificates
  add column if not exists prize_amount_ngn numeric(14, 2)
    check (prize_amount_ngn is null or prize_amount_ngn >= 0);

alter table public.certificates
  add column if not exists prize_label text;

alter table public.certificates
  add column if not exists issued_by uuid references public.profiles (id) on delete set null;

-- A certificate belongs to the course or the competition it was issued for.
-- The old `on delete set null` behaviour could not satisfy the check
-- constraint that follows it, so deleting a course or a competition that
-- had certificates failed. Cascading is the honest ownership rule: the
-- evidence is removed with the thing the evidence is about.
alter table public.certificates
  drop constraint if exists certificates_course_id_fkey;

alter table public.certificates
  add constraint certificates_course_id_fkey
  foreign key (course_id) references public.courses (id) on delete cascade;

alter table public.certificates
  drop constraint if exists certificates_competition_id_fkey;

alter table public.certificates
  add constraint certificates_competition_id_fkey
  foreign key (competition_id) references public.competitions (id) on delete cascade;

-- ─── The certificates behind a win ────────────────────────────────────────
-- A win can be proved by more than one certificate: when a team takes a
-- place, every member of that team receives one. The link table keeps the
-- whole set, so "which certificates prove this win" has an honest answer.
create table if not exists public.competition_winner_certificates (
  winner_id uuid not null references public.competition_winners (id) on delete cascade,
  certificate_id uuid not null references public.certificates (id) on delete cascade,
  primary key (winner_id, certificate_id)
);

create index if not exists competition_winner_certificates_certificate_idx
  on public.competition_winner_certificates (certificate_id);

-- ─── Row level security for the new tables ───────────────────────────────
alter table public.challenge_series enable row level security;
alter table public.challenge_series_weeks enable row level security;
alter table public.competition_prizes enable row level security;
alter table public.competition_winners enable row level security;
alter table public.competition_winner_certificates enable row level security;

-- The certificates behind a win are public: the winner list and the
-- certificates themselves are both on the public record.
drop policy if exists "competition_winner_certificates_public_read" on public.competition_winner_certificates;
create policy "competition_winner_certificates_public_read"
  on public.competition_winner_certificates
  for select using (true);

drop policy if exists "competition_winner_certificates_admin_write" on public.competition_winner_certificates;
create policy "competition_winner_certificates_admin_write"
  on public.competition_winner_certificates
  for all using (public.is_admin()) with check (public.is_admin());

-- Prize tables and winner lists are public information: a competition's
-- prize money and its winners are part of the competition's page.
drop policy if exists "competition_prizes_public_read" on public.competition_prizes;
create policy "competition_prizes_public_read" on public.competition_prizes
  for select using (true);

drop policy if exists "competition_winners_public_read" on public.competition_winners;
create policy "competition_winners_public_read" on public.competition_winners
  for select using (true);

-- Administrators may correct a prize table or a winner list by hand.
drop policy if exists "competition_prizes_admin_write" on public.competition_prizes;
create policy "competition_prizes_admin_write" on public.competition_prizes
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "competition_winners_admin_write" on public.competition_winners;
create policy "competition_winners_admin_write" on public.competition_winners
  for all using (public.is_admin()) with check (public.is_admin());

-- A series is public once it is running, finished or archived. A draft is
-- visible to the organiser who wrote it and to administrators.
drop policy if exists "challenge_series_read" on public.challenge_series;
create policy "challenge_series_read" on public.challenge_series
  for select using (
    status in ('active','completed','archived')
    or created_by = auth.uid()
    or public.is_admin()
  );

drop policy if exists "challenge_series_admin_write" on public.challenge_series;
create policy "challenge_series_admin_write" on public.challenge_series
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "challenge_series_weeks_read" on public.challenge_series_weeks;
create policy "challenge_series_weeks_read" on public.challenge_series_weeks
  for select using (
    exists (
      select 1 from public.challenge_series s
      where s.id = challenge_series_weeks.series_id
        and (
          s.status in ('active','completed','archived')
          or s.created_by = auth.uid()
          or public.is_admin()
        )
    )
  );

drop policy if exists "challenge_series_weeks_admin_write" on public.challenge_series_weeks;
create policy "challenge_series_weeks_admin_write" on public.challenge_series_weeks
  for all using (public.is_admin()) with check (public.is_admin());

-- ─── Archived competitions stay readable ──────────────────────────────────
-- The public read policy lists the visible statuses. `archived` joins them:
-- an archive is public, it is simply no longer running.
drop policy if exists "competitions_read_open_or_own" on public.competitions;
create policy "competitions_read_open_or_own" on public.competitions
  for select using (
    status in ('upcoming','open','closed','judging','completed','archived')
    or organiser_id = auth.uid()
    or public.is_admin()
  );

-- ─── The leaderboard now counts teams, not team members ───────────────────
-- Previously the leaderboard grouped submissions by (profile, team), so a
-- team with three members who all submitted appeared three times. A team is
-- one entry; its score is the best score any of its members achieved.
--
-- The function is SECURITY DEFINER, so it cannot lean on the row-level
-- security of `competitions` to decide what a caller may see. A competition
-- that is not public yet — a draft — has no public leaderboard: only its
-- organiser and an administrator can read it.
create or replace function public.competition_leaderboard(comp_id uuid)
returns table (
  rank bigint,
  profile_id uuid,
  team_id uuid,
  display_name text,
  best_score numeric,
  submission_count bigint,
  last_submission_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select c.id
    from public.competitions c
    where c.id = comp_id
      and (
        c.status in ('upcoming','open','closed','judging','completed','archived')
        or c.organiser_id = auth.uid()
        or public.is_admin()
      )
  ),
  direction as (
    select evaluation_direction from public.competitions where id = comp_id
  ),
  best as (
    select
      s.competition_id,
      case when s.team_id is not null then null::uuid else s.profile_id end as profile_id,
      s.team_id,
      case
        when (select evaluation_direction from direction) = 'minimize' then min(s.score)
        else max(s.score)
      end as best_score,
      count(*) as submission_count,
      max(s.created_at) as last_submission_at
    from public.submissions s
    where s.competition_id in (select id from visible)
      and s.status = 'scored'
      and s.score is not null
    group by s.competition_id,
             (case when s.team_id is not null then null::uuid else s.profile_id end),
             s.team_id
  )
  select
    row_number() over (
      order by
        case when (select evaluation_direction from direction) = 'minimize' then best_score end asc,
        case when (select evaluation_direction from direction) = 'maximize' then best_score end desc,
        last_submission_at asc
    ) as rank,
    b.profile_id,
    b.team_id,
    coalesce(t.name, p.username, 'Participant') as display_name,
    b.best_score,
    b.submission_count,
    b.last_submission_at
  from best b
  left join public.teams t on t.id = b.team_id
  left join public.profiles p on p.id = b.profile_id
  order by 1;
$$;

-- ─── The counters count the rows that are actually there ──────────────────
-- The old triggers only ever incremented, so the cached counts drifted as
-- soon as anything was withdrawn or removed. The counts are now recomputed
-- from the rows themselves after every change.
--
-- `NEW` is unassigned on a DELETE, so the competition is read from `OLD`
-- there. Reading `NEW` in a delete trigger raises an error.
create or replace function public.recompute_competition_counters(target uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.competitions c
     set participant_count = (
           select count(*)
             from (
               select cp.profile_id as person
                 from public.competition_participants cp
                where cp.competition_id = c.id
                  and cp.profile_id is not null
               union
               select tm.profile_id
                 from public.team_members tm
                 join public.competition_participants cp on cp.team_id = tm.team_id
                where cp.competition_id = c.id
             ) people
         ),
         submission_count = (
           select count(*) from public.submissions s where s.competition_id = c.id
         )
   where c.id = target;
$$;

revoke execute on function public.recompute_competition_counters(uuid) from public, anon, authenticated;

create or replace function public.refresh_competition_counters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_competition uuid;
begin
  if tg_table_name = 'submissions' then
    if tg_op = 'DELETE' then
      v_competition := old.competition_id;
    else
      v_competition := new.competition_id;
    end if;
  elsif tg_table_name = 'competition_participants' then
    if tg_op = 'DELETE' then
      v_competition := old.competition_id;
    else
      v_competition := new.competition_id;
    end if;
  else
    -- team_members: the competition is reached through the team.
    select t.competition_id into v_competition
    from public.teams t
    where t.id = case when tg_op = 'DELETE' then old.team_id else new.team_id end;
  end if;

  if v_competition is null then
    return null;
  end if;

  perform public.recompute_competition_counters(v_competition);

  return null;
end;
$$;

drop trigger if exists participants_count on public.competition_participants;
drop trigger if exists submissions_count on public.submissions;

create trigger competition_participants_count
  after insert or delete on public.competition_participants
  for each row execute function public.refresh_competition_counters();

create trigger competition_team_members_count
  after insert or delete on public.team_members
  for each row execute function public.refresh_competition_counters();

create trigger competition_submissions_count
  after insert or delete on public.submissions
  for each row execute function public.refresh_competition_counters();

-- ─── Registration is unique ───────────────────────────────────────────────
-- A member registers once per competition, and a team registers once.
create unique index if not exists competition_participants_profile_unique
  on public.competition_participants (competition_id, profile_id)
  where profile_id is not null;

create unique index if not exists competition_participants_team_unique
  on public.competition_participants (competition_id, team_id)
  where team_id is not null;

-- ─── Registration is decided by the database ──────────────────────────────
-- The old policy let a member write a registration row for any competition
-- and register twice: once alone and once through a team. The database now
-- refuses both.
-- A registration row written straight into the table still has to obey the
-- rules: the competition must be open, the deadline must not have passed,
-- and the member must not already be entered.
create or replace function public.enforce_competition_registration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_deadline timestamptz;
begin
  -- The platform's own workflows (the audited RPCs below) check everything
  -- themselves and report a friendly message.
  if public.is_platform_write() or public.is_admin() then
    return new;
  end if;

  select c.status, c.deadline into v_status, v_deadline
  from public.competitions c
  where c.id = new.competition_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_status not in ('upcoming','open') then
    raise exception 'This competition is not open for registration.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if new.profile_id is not null and exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = new.competition_id
       and tm.profile_id = new.profile_id
  ) then
    raise exception 'You are already registered with a team for this competition.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists competition_participants_registration on public.competition_participants;
create trigger competition_participants_registration
  before insert on public.competition_participants
  for each row execute function public.enforce_competition_registration();

-- ─── Team leadership is not a browser decision ───────────────────────────
-- A leader cannot be changed by updating the team row; the transfer goes
-- through `transfer_team_leadership`. Neither can a team be moved to
-- another competition, or have its address rewritten behind the links
-- that point at it.
create or replace function public.protect_team_leadership()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() or public.is_admin() then
    return new;
  end if;

  new.leader_id := old.leader_id;
  new.competition_id := old.competition_id;
  new.slug := old.slug;
  return new;
end;
$$;

drop trigger if exists teams_protect_leadership on public.teams;
create trigger teams_protect_leadership
  before update on public.teams
  for each row execute function public.protect_team_leadership();

-- ─── The browser no longer writes competition rows directly ─────────────
-- Registration, team creation, team membership and competition creation
-- are decided by the audited functions above. Each of them runs in one
-- transaction and writes the audit row that records what happened.
--
-- The direct write policies are therefore closed to administrators. The
-- rules themselves still stand in the triggers above, so they hold even
-- if a policy is ever widened again.
drop policy if exists "competitions_insert_organisers" on public.competitions;
create policy "competitions_insert_admin" on public.competitions
  for insert with check (public.is_admin());

drop policy if exists "participants_join_self" on public.competition_participants;
create policy "participants_insert_admin" on public.competition_participants
  for insert with check (public.is_admin());

drop policy if exists "participants_leave" on public.competition_participants;
create policy "participants_delete_admin" on public.competition_participants
  for delete using (public.is_admin());

drop policy if exists "teams_insert_leader" on public.teams;
create policy "teams_insert_admin" on public.teams
  for insert with check (public.is_admin());

drop policy if exists "teams_delete_leader" on public.teams;
create policy "teams_delete_admin" on public.teams
  for delete using (public.is_admin());

drop policy if exists "team_members_insert" on public.team_members;
create policy "team_members_insert_admin" on public.team_members
  for insert with check (public.is_admin());

drop policy if exists "team_members_delete" on public.team_members;
create policy "team_members_delete_admin" on public.team_members
  for delete using (public.is_admin());

-- ─── A submission belongs to the team it was made for ─────────────────────
-- The insert policy now refuses a submission that claims a team the
-- submitter is not a member of.
drop policy if exists "submissions_insert_own" on public.submissions;
create policy "submissions_insert_own" on public.submissions
  for insert with check (
    profile_id = auth.uid()
    and (
      team_id is null
      or exists (
        select 1 from public.team_members tm
        where tm.team_id = submissions.team_id
          and tm.profile_id = auth.uid()
      )
    )
  );

-- ─── A submission is admitted, not merely accepted ───────────────────────
-- The old insert policy only checked that the row belonged to the caller.
-- A member could therefore write an entry into a competition they had
-- never entered, into a competition that was closed, after the deadline,
-- or — worst of all — with a score already attached to it.
--
-- The admission rules now live in the database and are checked on every
-- insert, whoever writes it: the browser, the scoring route, or an
-- administrator. The rules are deliberately *not* skipped for platform
-- writes, because the scoring route inserts with the service-role key and
-- must be held to the same rules as everybody else.
create or replace function public.enforce_submission_admission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_deadline timestamptz;
  v_team_competition uuid;
begin
  select c.status, c.deadline into v_status, v_deadline
    from public.competitions c
   where c.id = new.competition_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_status <> 'open' then
    raise exception 'This competition is not accepting submissions.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if new.team_id is null then
    -- Entered on their own.
    if not exists (
      select 1
        from public.competition_participants cp
       where cp.competition_id = new.competition_id
         and cp.profile_id = new.profile_id
    ) then
      raise exception 'You are not registered for this competition.' using errcode = '22023';
    end if;
  else
    -- Entered through a team.
    select t.competition_id into v_team_competition
      from public.teams t
     where t.id = new.team_id;

    if v_team_competition is null or v_team_competition <> new.competition_id then
      raise exception 'That team is not entered in this competition.' using errcode = '22023';
    end if;

    if not exists (
      select 1
        from public.team_members tm
       where tm.team_id = new.team_id
         and tm.profile_id = new.profile_id
    ) then
      raise exception 'You are not a member of that team.' using errcode = '22023';
    end if;

    if not exists (
      select 1
        from public.competition_participants cp
       where cp.competition_id = new.competition_id
         and cp.team_id = new.team_id
    ) then
      raise exception 'That team is not registered for this competition.' using errcode = '22023';
    end if;
  end if;

  -- A score is the scoring service's to give. An entry arrives queued and
  -- unscored; anything else is a forgery.
  if new.status is distinct from 'queued' then
    raise exception 'A new entry is always queued for scoring.' using errcode = '42501';
  end if;

  if new.score is not null then
    raise exception 'A score can only be set by the scoring service.' using errcode = '42501';
  end if;

  if new.scored_at is not null then
    raise exception 'A new entry cannot already be scored.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists submissions_admission on public.submissions;
create trigger submissions_admission
  before insert on public.submissions
  for each row execute function public.enforce_submission_admission();

-- ─── Only the scoring service may set a score ───────────────────────────
-- No member has an update policy on `submissions`, but the rule is stated
-- in the database as well, so that a policy mistake can never hand out a
-- leaderboard position.
create or replace function public.protect_submission_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_platform_write() or public.is_admin() then
    return new;
  end if;

  new.score := old.score;
  new.status := old.status;
  new.scored_at := old.scored_at;
  new.error_message := old.error_message;
  return new;
end;
$$;

drop trigger if exists submissions_protect_score on public.submissions;
create trigger submissions_protect_score
  before update on public.submissions
  for each row execute function public.protect_submission_score();

-- ─── A scored entry earns the platform's published reputation ───────────
-- The ledger's `competition_submission` rule pays 20 points for "a valid,
-- scored entry to a competition". The award is made when the entry is
-- scored, so an entry that failed validation never earns anything. It is
-- made once per competition, so a member cannot farm points by submitting
-- the same entry over and over.
create or replace function public.award_competition_submission_reputation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
begin
  if new.status is distinct from 'scored'
     or new.score is null
     or old.status is not distinct from 'scored' then
    return null;
  end if;

  select c.title into v_title
    from public.competitions c
   where c.id = new.competition_id;

  perform public.award_reputation(
    new.profile_id,
    'competition_submission',
    'competition',
    new.competition_id::text,
    'Submitted a scored entry to ' || coalesce(v_title, 'a competition')
  );

  return null;
end;
$$;

drop trigger if exists submissions_award_reputation on public.submissions;
create trigger submissions_award_reputation
  after update on public.submissions
  for each row execute function public.award_competition_submission_reputation();

-- ─── The state of a competition is decided in the database ─────────────────
-- A direct write to `competitions.status` is ignored unless the platform is
-- the writer. Every real change goes through `set_competition_status`,
-- which writes the audit row and notifies the participants.
--
-- The same is true of the columns that decide what the competition *is*:
-- the metric and its direction (which set the order of the leaderboard),
-- the prize headline, who owns the competition, and the shape of the
-- entries. Those are set once, by the platform's own functions.
create or replace function public.protect_competition_workflow_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() or public.is_admin() then
    return new;
  end if;

  new.status := old.status;
  new.prize_amount_ngn := old.prize_amount_ngn;
  new.winners_announced_at := old.winners_announced_at;
  new.winners_announced_by := old.winners_announced_by;
  new.evaluation_metric := old.evaluation_metric;
  new.evaluation_direction := old.evaluation_direction;
  new.organiser_id := old.organiser_id;
  new.participation_type := old.participation_type;
  new.max_team_size := old.max_team_size;
  return new;
end;
$$;

drop trigger if exists competitions_protect_workflow on public.competitions;
create trigger competitions_protect_workflow
  before update on public.competitions
  for each row execute function public.protect_competition_workflow_columns();

-- ─── Set the prize table ──────────────────────────────────────────────────
-- `prizes` is a JSON array of {position, label, amount_ngn, description}.
-- The whole table is replaced in one transaction, so a half-written prize
-- table is never visible.
create or replace function public.set_competition_prizes(
  target uuid,
  prizes jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_organiser uuid;
  v_item jsonb;
  v_position integer;
  v_label text;
  v_amount numeric;
  v_seen integer[] := '{}';
  v_total numeric := 0;
  v_count integer;
begin
  if v_actor is null then
    raise exception 'You must be signed in to set prizes.' using errcode = '42501';
  end if;

  if prizes is null or jsonb_typeof(prizes) <> 'array' then
    raise exception 'Prizes must be given as a list.' using errcode = '22023';
  end if;

  if jsonb_array_length(prizes) > 20 then
    raise exception 'A competition may have at most 20 prizes.' using errcode = '22023';
  end if;

  select organiser_id into v_organiser
    from public.competitions where id = target;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_organiser <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can set the prizes.'
      using errcode = '42501';
  end if;

  -- Validate the whole list before touching a single row.
  for v_item in select * from jsonb_array_elements(prizes) loop
    if not coalesce(v_item ->> 'position', '') ~ '^[0-9]{1,3}$' then
      raise exception 'Every prize needs a place number between 1 and 100.'
        using errcode = '22023';
    end if;
    v_position := (v_item ->> 'position')::integer;

    if v_position < 1 or v_position > 100 then
      raise exception 'Every prize needs a place number between 1 and 100.'
        using errcode = '22023';
    end if;

    if v_position = any(v_seen) then
      raise exception 'Two prizes cannot share the same place.' using errcode = '22023';
    end if;
    v_seen := array_append(v_seen, v_position);

    v_label := btrim(coalesce(v_item ->> 'label', ''));
    if char_length(v_label) < 1 or char_length(v_label) > 120 then
      raise exception 'Every prize needs a label of at most 120 characters.'
        using errcode = '22023';
    end if;

    if not coalesce(btrim(coalesce(v_item ->> 'amount_ngn', '')), '') ~ '^[0-9]{0,12}(\.[0-9]{1,2})?$' then
      raise exception 'A prize amount must be a number in Naira.' using errcode = '22023';
    end if;
    v_amount := coalesce(nullif(btrim(coalesce(v_item ->> 'amount_ngn', '')), '')::numeric, 0);

    if v_amount < 0 then
      raise exception 'Prize amounts cannot be negative.' using errcode = '22023';
    end if;
  end loop;

  delete from public.competition_prizes where competition_id = target;

  insert into public.competition_prizes
    (competition_id, position, label, amount_ngn, description)
  select
    target,
    (item ->> 'position')::integer,
    btrim(item ->> 'label'),
    coalesce(nullif(btrim(coalesce(item ->> 'amount_ngn', '')), '')::numeric, 0),
    nullif(btrim(coalesce(item ->> 'description', '')), '')
  from jsonb_array_elements(prizes) item;

  select count(*), coalesce(sum(amount_ngn), 0)
    into v_count, v_total
    from public.competition_prizes
   where competition_id = target;

  -- The headline prize figure on the competition is the total of the table.
  update public.competitions
     set prize_amount_ngn = v_total,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'competition.prizes_set',
    'competition',
    target::text,
    jsonb_build_object('count', v_count, 'total_ngn', v_total)
  );

  return v_count;
end;
$$;

revoke execute on function public.set_competition_prizes(uuid, jsonb) from public, anon;
grant execute on function public.set_competition_prizes(uuid, jsonb) to authenticated;

-- ─── Change who may enter and how big a team may be ──────────────────────
-- The rules of entry are set when the competition is published, and the
-- browser cannot change them afterwards. Changing them rewrites the
-- conditions everybody else entered under, so it is allowed only while
-- the competition has no entries at all.
create or replace function public.set_competition_rules(
  target uuid,
  new_participation_type text,
  new_max_team_size integer
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_organiser uuid;
  v_status text;
  v_type text := coalesce(new_participation_type, 'individual');
  v_max integer := coalesce(new_max_team_size, 1);
begin
  if v_actor is null then
    raise exception 'You must be signed in to change the rules.' using errcode = '42501';
  end if;

  select organiser_id, status into v_organiser, v_status
    from public.competitions
   where id = target;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_organiser <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can change the rules.'
      using errcode = '42501';
  end if;

  if v_status not in ('draft','upcoming','open') then
    raise exception 'The rules of a running competition cannot be changed.' using errcode = '22023';
  end if;

  if v_type not in ('individual','team','both') then
    raise exception 'Unknown participation type "%".', v_type using errcode = '22023';
  end if;

  if v_max < 1 or v_max > 10 then
    raise exception 'A team may have between 1 and 10 members.' using errcode = '22023';
  end if;

  if v_type = 'individual' and v_max <> 1 then
    raise exception 'An individual-only competition cannot have a team size above one.'
      using errcode = '22023';
  end if;

  if v_type = 'team' and v_max < 2 then
    raise exception 'A team-only competition must allow at least two members.' using errcode = '22023';
  end if;

  if exists (select 1 from public.competition_participants where competition_id = target)
     or exists (select 1 from public.teams where competition_id = target)
     or exists (select 1 from public.submissions where competition_id = target) then
    raise exception 'This competition already has entries, so its rules cannot be changed.'
      using errcode = '22023';
  end if;

  update public.competitions
     set participation_type = v_type,
         max_team_size = v_max,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'competition.rules_set',
    'competition',
    target::text,
    jsonb_build_object('participation_type', v_type, 'max_team_size', v_max)
  );

  return v_type;
end;
$$;

revoke execute on function public.set_competition_rules(uuid, text, integer) from public, anon;
grant execute on function public.set_competition_rules(uuid, text, integer) to authenticated;

-- ─── Change the state of a competition ────────────────────────────────────
-- The transition graph is the platform's, not the browser's:
--
--   draft     -> upcoming, open, archived
--   upcoming  -> open, closed, archived
--   open      -> closed, judging, archived
--   closed    -> judging, completed, archived
--   judging   -> completed, archived
--   completed -> archived
--   archived  -> completed        (administrators only)
create or replace function public.set_competition_status(
  target uuid,
  new_status text,
  note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_organiser uuid;
  v_current text;
  v_title text;
  v_slug text;
  v_allowed boolean;
  v_note text := note;
begin
  if v_actor is null then
    raise exception 'You must be signed in to change a competition.' using errcode = '42501';
  end if;

  if new_status is null
     or new_status not in ('draft','upcoming','open','closed','judging','completed','archived') then
    raise exception 'Unknown competition status "%".', coalesce(new_status, '')
      using errcode = '22023';
  end if;

  select organiser_id, status, title, slug
    into v_organiser, v_current, v_title, v_slug
    from public.competitions
   where id = target;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_organiser <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can change this competition.'
      using errcode = '42501';
  end if;

  v_allowed := case v_current
    when 'draft'     then new_status in ('upcoming','open','archived')
    when 'upcoming'  then new_status in ('open','closed','archived')
    when 'open'      then new_status in ('closed','judging','archived')
    when 'closed'    then new_status in ('judging','completed','archived')
    when 'judging'   then new_status in ('completed','archived')
    when 'completed' then new_status = 'archived'
    when 'archived'  then public.is_admin() and new_status = 'completed'
    else false
  end;

  if not v_allowed then
    raise exception 'A competition cannot move from "%" to "%".', v_current, new_status
      using errcode = '22023';
  end if;

  update public.competitions
     set status = new_status,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'competition.status_' || new_status,
    'competition',
    target::text,
    jsonb_build_object('from', v_current, 'to', new_status, 'note', v_note)
  );

  -- Participants are told when the competition opens, closes and finishes.
  if new_status in ('open','closed','judging','completed','archived') then
    insert into public.notifications (profile_id, title, body, link)
    select distinct recipient.profile_id,
           case new_status
             when 'open' then 'Registration is open: ' || v_title
             when 'closed' then 'Submissions are closed: ' || v_title
             when 'judging' then 'Judging has started: ' || v_title
             when 'completed' then 'Results are final: ' || v_title
             else 'Competition archived: ' || v_title
           end,
           case new_status
             when 'open' then 'You can submit your solution until the deadline.'
             when 'closed' then 'The submission window has closed. The leaderboard stays public.'
             when 'judging' then 'Your submission is being scored and reviewed.'
             when 'completed' then 'The winners have been announced and certificates issued.'
             else 'This competition is now archived. Its results remain available.'
           end,
           '/competitions/' || v_slug
      from (
        select cp.profile_id
          from public.competition_participants cp
         where cp.competition_id = target and cp.profile_id is not null
        union
        select tm.profile_id
          from public.team_members tm
          join public.competition_participants cp on cp.team_id = tm.team_id
         where cp.competition_id = target
      ) recipient;
  end if;

  return new_status;
end;
$$;

revoke execute on function public.set_competition_status(uuid, text, text) from public, anon;
grant execute on function public.set_competition_status(uuid, text, text) to authenticated;

-- ─── Announce the winners ─────────────────────────────────────────────────
-- `winners` is a JSON array of {rank, profile_id?, team_id?}. Each announced
-- rank is checked against the live leaderboard: a prize can only be awarded
-- to the entry that actually holds that place.
create or replace function public.announce_competition_winners(
  target uuid,
  winners jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_organiser uuid;
  v_status text;
  v_title text;
  v_slug text;
  v_item jsonb;
  v_rank integer;
  v_profile uuid;
  v_team uuid;
  v_board_rank bigint;
  v_score numeric;
  v_prize_id uuid;
  v_prize_label text;
  v_prize_amount numeric;
  v_winner_id uuid;
  v_certificate uuid;
  v_count integer := 0;
  v_holder uuid;
  v_rule text;
begin
  if v_actor is null then
    raise exception 'You must be signed in to announce winners.' using errcode = '42501';
  end if;

  if winners is null or jsonb_typeof(winners) <> 'array' then
    raise exception 'Winners must be given as a list.' using errcode = '22023';
  end if;

  if jsonb_array_length(winners) = 0 then
    raise exception 'There are no winners to announce.' using errcode = '22023';
  end if;

  select organiser_id, status, title, slug
    into v_organiser, v_status, v_title, v_slug
    from public.competitions
   where id = target;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_organiser <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can announce winners.'
      using errcode = '42501';
  end if;

  if v_status not in ('closed','judging','completed','archived') then
    raise exception 'Winners can only be announced once submissions have closed.'
      using errcode = '22023';
  end if;

  -- Announcing again replaces the previous announcement.
  delete from public.certificates
   where competition_id = target and rank is not null;

  delete from public.competition_winners where competition_id = target;

  for v_item in select * from jsonb_array_elements(winners) loop
    if not coalesce(v_item ->> 'rank', '') ~ '^[0-9]{1,3}$' then
      raise exception 'A winner rank must be between 1 and 100.' using errcode = '22023';
    end if;
    v_rank := (v_item ->> 'rank')::integer;

    if v_rank < 1 or v_rank > 100 then
      raise exception 'A winner rank must be between 1 and 100.' using errcode = '22023';
    end if;

    v_profile := nullif(btrim(coalesce(v_item ->> 'profile_id', '')), '')::uuid;
    v_team := nullif(btrim(coalesce(v_item ->> 'team_id', '')), '')::uuid;

    if v_profile is null and v_team is null then
      raise exception 'Every winner needs a participant or a team.' using errcode = '22023';
    end if;

    if v_profile is not null and v_team is not null then
      raise exception 'A winner is either a participant or a team, never both.'
        using errcode = '22023';
    end if;

    -- The place must match the leaderboard.
    select lb.rank, lb.best_score
      into v_board_rank, v_score
      from public.competition_leaderboard(target) lb
     where (v_profile is not null and lb.profile_id = v_profile)
        or (v_team is not null and lb.team_id = v_team);

    if v_board_rank is null then
      raise exception 'That entry has no scored submission in this competition.'
        using errcode = '22023';
    end if;

    if v_board_rank <> v_rank then
      raise exception 'Rank % is held by a different entry - the leaderboard says rank %.',
        v_rank, v_board_rank using errcode = '22023';
    end if;

    select id, label, amount_ngn
      into v_prize_id, v_prize_label, v_prize_amount
      from public.competition_prizes
     where competition_id = target and position = v_rank;

    insert into public.competition_winners
      (competition_id, prize_id, profile_id, team_id, rank, score, announced_by)
    values
      (target, v_prize_id, v_profile, v_team, v_rank, v_score, v_actor)
    returning id into v_winner_id;

    -- The platform's published reputation rules pay the winner. First place
    -- earns the winner's rule, places two to ten earn the top-ten rule, and
    -- a place outside the top ten earns no placement bonus at all.
    v_rule := case
                when v_rank = 1 then 'competition_winner'
                when v_rank <= 10 then 'competition_top_10'
                else null
              end;

    -- A certificate is issued to the person, or to every member of the
    -- team that took the place. A team that wins holds several
    -- certificates, so each one is linked to the win rather than the win
    -- pointing at a single one.
    if v_team is not null then
      for v_holder in
        select tm.profile_id
          from public.team_members tm
         where tm.team_id = v_team
         order by case tm.role when 'leader' then 0 else 1 end, tm.joined_at
      loop
        insert into public.certificates
          (profile_id, competition_id, title, rank, prize_amount_ngn, prize_label, issued_by)
        values
          (v_holder, target, v_title, v_rank, v_prize_amount, v_prize_label, v_actor)
        returning id into v_certificate;

        insert into public.competition_winner_certificates (winner_id, certificate_id)
        values (v_winner_id, v_certificate)
        on conflict do nothing;

        -- The platform's published reputation rules pay the winner.
        if v_rule is not null then
          perform public.award_reputation(
            v_holder,
            v_rule,
            'competition',
            target::text,
            'Placed ' || v_rank || ' in ' || v_title
          );
        end if;
      end loop;

      insert into public.notifications (profile_id, title, body, link)
      select tm.profile_id,
             'You won: ' || v_title,
             case when coalesce(v_prize_amount, 0) > 0
               then 'Place ' || v_rank || ' - ' || coalesce(v_prize_label, 'Winner')
                    || ' (' || v_prize_amount || ' NGN). Your certificate is ready.'
               else 'Place ' || v_rank || ' - ' || coalesce(v_prize_label, 'Winner')
                    || '. Your certificate is ready.'
             end,
             '/competitions/' || v_slug
        from public.team_members tm
       where tm.team_id = v_team;
    else
      insert into public.certificates
        (profile_id, competition_id, title, rank, prize_amount_ngn, prize_label, issued_by)
      values
        (v_profile, target, v_title, v_rank, v_prize_amount, v_prize_label, v_actor)
      returning id into v_certificate;

      insert into public.competition_winner_certificates (winner_id, certificate_id)
      values (v_winner_id, v_certificate)
      on conflict do nothing;

      if v_rule is not null then
        perform public.award_reputation(
          v_profile,
          v_rule,
          'competition',
          target::text,
          'Placed ' || v_rank || ' in ' || v_title
        );
      end if;

      insert into public.notifications (profile_id, title, body, link)
      values (
        v_profile,
        'You won: ' || v_title,
        case when coalesce(v_prize_amount, 0) > 0
          then 'Place ' || v_rank || ' - ' || coalesce(v_prize_label, 'Winner')
               || ' (' || v_prize_amount || ' NGN). Your certificate is ready.'
          else 'Place ' || v_rank || ' - ' || coalesce(v_prize_label, 'Winner')
               || '. Your certificate is ready.'
        end,
        '/competitions/' || v_slug
      );
    end if;

    v_count := v_count + 1;
  end loop;

  update public.competitions
     set winners_announced_at = now(),
         winners_announced_by = v_actor,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'competition.winners_announced',
    'competition',
    target::text,
    jsonb_build_object('winners', v_count, 'title', v_title)
  );

  return v_count;
end;
$$;

revoke execute on function public.announce_competition_winners(uuid, jsonb) from public, anon;
grant execute on function public.announce_competition_winners(uuid, jsonb) to authenticated;

-- ─── Register for a competition ───────────────────────────────────────────
create or replace function public.register_competition(comp_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_type text;
  v_deadline timestamptz;
  v_participant uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to register.' using errcode = '42501';
  end if;

  select status, participation_type, deadline
    into v_status, v_type, v_deadline
    from public.competitions
   where id = comp_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_status not in ('upcoming','open') then
    raise exception 'This competition is not open for registration.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if v_type = 'team' then
    raise exception 'This competition is open to teams only - create or join a team.'
      using errcode = '22023';
  end if;

  if exists (
    select 1 from public.competition_participants
     where competition_id = comp_id and profile_id = v_actor
  ) then
    raise exception 'You are already registered for this competition.' using errcode = '22023';
  end if;

  if exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = comp_id and tm.profile_id = v_actor
  ) then
    raise exception 'You are already registered with a team for this competition.'
      using errcode = '22023';
  end if;

  insert into public.competition_participants (competition_id, profile_id)
  values (comp_id, v_actor)
  returning id into v_participant;

  return v_participant;
end;
$$;

revoke execute on function public.register_competition(uuid) from public, anon;
grant execute on function public.register_competition(uuid) to authenticated;

-- ─── Withdraw from a competition ──────────────────────────────────────────
create or replace function public.unregister_competition(comp_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_deadline timestamptz;
begin
  if v_actor is null then
    raise exception 'You must be signed in to withdraw.' using errcode = '42501';
  end if;

  select status, deadline into v_status, v_deadline
    from public.competitions
   where id = comp_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  -- A competition that is running has its entries; once it has closed the
  -- result stands and cannot be withdrawn.
  if v_status not in ('upcoming','open') then
    raise exception 'Entries can only be withdrawn while the competition is still running.'
      using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = comp_id and tm.profile_id = v_actor
  ) then
    raise exception 'Leave your team before withdrawing from the competition.'
      using errcode = '22023';
  end if;

  -- Withdrawing removes the member's entries as well: an entry that was
  -- withdrawn must not stay on the leaderboard.
  delete from public.submissions
   where competition_id = comp_id
     and profile_id = v_actor
     and team_id is null;

  delete from public.competition_participants
   where competition_id = comp_id and profile_id = v_actor;

  if not found then
    raise exception 'You are not registered for this competition.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.unregister_competition(uuid) from public, anon;
grant execute on function public.unregister_competition(uuid) to authenticated;

-- ─── Create a team ────────────────────────────────────────────────────────
create or replace function public.create_competition_team(
  comp_id uuid,
  team_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_type text;
  v_max integer;
  v_deadline timestamptz;
  v_name text := btrim(coalesce(team_name, ''));
  v_slug text;
  v_team uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to create a team.' using errcode = '42501';
  end if;

  select status, participation_type, max_team_size, deadline
    into v_status, v_type, v_max, v_deadline
    from public.competitions
   where id = comp_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_status not in ('upcoming','open') then
    raise exception 'This competition is not open for registration.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if v_type = 'individual' then
    raise exception 'This competition is open to individuals only.' using errcode = '22023';
  end if;

  if v_max < 2 then
    raise exception 'This competition does not allow teams.' using errcode = '22023';
  end if;

  if char_length(v_name) < 3 or char_length(v_name) > 60 then
    raise exception 'A team name must be between 3 and 60 characters.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.competition_participants
     where competition_id = comp_id and profile_id = v_actor
  ) then
    raise exception 'You are already registered for this competition.' using errcode = '22023';
  end if;

  if exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = comp_id and tm.profile_id = v_actor
  ) then
    raise exception 'You are already registered with a team for this competition.'
      using errcode = '22023';
  end if;

  -- A readable, unique slug inside the competition.
  v_slug := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  if char_length(v_slug) < 3 then
    v_slug := 'team';
  end if;
  v_slug := left(v_slug, 50) || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);

  insert into public.teams (competition_id, name, slug, leader_id)
  values (comp_id, v_name, v_slug, v_actor)
  returning id into v_team;

  insert into public.team_members (team_id, profile_id, role)
  values (v_team, v_actor, 'leader');

  insert into public.competition_participants (competition_id, team_id)
  values (comp_id, v_team);

  return v_team;
end;
$$;

revoke execute on function public.create_competition_team(uuid, text) from public, anon;
grant execute on function public.create_competition_team(uuid, text) to authenticated;

-- ─── Join a team ──────────────────────────────────────────────────────────
create or replace function public.join_competition_team(team uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_competition uuid;
  v_status text;
  v_type text;
  v_max integer;
  v_deadline timestamptz;
  v_members integer;
begin
  if v_actor is null then
    raise exception 'You must be signed in to join a team.' using errcode = '42501';
  end if;

  select t.competition_id, c.status, c.participation_type, c.max_team_size, c.deadline
    into v_competition, v_status, v_type, v_max, v_deadline
    from public.teams t
    join public.competitions c on c.id = t.competition_id
   where t.id = team;

  if not found then
    raise exception 'That team does not exist.' using errcode = 'P0002';
  end if;

  if v_status not in ('upcoming','open') then
    raise exception 'This competition is not open for registration.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if v_type = 'individual' then
    raise exception 'This competition is open to individuals only.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.team_members
     where team_id = team and profile_id = v_actor
  ) then
    raise exception 'You are already in this team.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.competition_participants
     where competition_id = v_competition and profile_id = v_actor
  ) then
    raise exception 'You are already registered for this competition.' using errcode = '22023';
  end if;

  -- One team per member per competition.
  if exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = v_competition and tm.profile_id = v_actor
  ) then
    raise exception 'You are already registered with a team for this competition.'
      using errcode = '22023';
  end if;

  select count(*) into v_members
    from public.team_members
   where team_id = team;

  if v_members >= v_max then
    raise exception 'This team already has the maximum of % members.', v_max
      using errcode = '22023';
  end if;

  insert into public.team_members (team_id, profile_id, role)
  values (team, v_actor, 'member');

  -- The team is registered once; the individual is covered by the team row.
  insert into public.competition_participants (competition_id, team_id)
  values (v_competition, team)
  on conflict do nothing;
end;
$$;

revoke execute on function public.join_competition_team(uuid) from public, anon;
grant execute on function public.join_competition_team(uuid) to authenticated;

-- ─── Leave a team ─────────────────────────────────────────────────────────
-- The leader may leave: the longest-standing remaining member is promoted,
-- so a team is never left without a leader.
--
-- The team row itself is kept when the last member leaves. Deleting it
-- would cascade `ON DELETE SET NULL` over the team's submissions, turning
-- its scored entries into unattributed individual ones and rewriting the
-- leaderboard. An empty team keeps its history; it simply stops counting
-- towards the participant total.
create or replace function public.leave_competition_team(team uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_successor uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to leave a team.' using errcode = '42501';
  end if;

  select tm.role
    into v_role
    from public.team_members tm
    join public.teams t on t.id = tm.team_id
   where tm.team_id = team and tm.profile_id = v_actor;

  if not found then
    raise exception 'You are not a member of this team.' using errcode = '22023';
  end if;

  if v_role = 'leader' then
    select tm.profile_id into v_successor
      from public.team_members tm
     where tm.team_id = team and tm.profile_id <> v_actor
     order by tm.joined_at
     limit 1;

    if v_successor is not null then
      update public.team_members set role = 'member'
       where team_id = team and profile_id = v_successor;

      update public.teams set leader_id = v_successor where id = team;
    end if;
  end if;

  delete from public.team_members where team_id = team and profile_id = v_actor;

  -- When the last member leaves, the team is no longer entered in the
  -- competition, so its registration is withdrawn. The team row itself is
  -- kept: deleting it would cascade `ON DELETE SET NULL` over the team's
  -- submissions, turning its scored entries into unattributed individual
  -- ones and rewriting the leaderboard. An empty team keeps its history;
  -- it simply stops counting towards the participant total.
  if not exists (select 1 from public.team_members where team_id = team) then
    delete from public.competition_participants where team_id = team;
  end if;
end;
$$;

revoke execute on function public.leave_competition_team(uuid) from public, anon;
grant execute on function public.leave_competition_team(uuid) to authenticated;

-- ─── Remove a member ──────────────────────────────────────────────────────
create or replace function public.remove_team_member(team uuid, member uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_leader uuid;
  v_role text;
begin
  if v_actor is null then
    raise exception 'You must be signed in to manage a team.' using errcode = '42501';
  end if;

  select t.leader_id into v_leader from public.teams t where t.id = team;

  if not found then
    raise exception 'That team does not exist.' using errcode = 'P0002';
  end if;

  if v_leader <> v_actor and not public.is_admin() then
    raise exception 'Only the team leader or an administrator can remove a member.'
      using errcode = '42501';
  end if;

  select tm.role into v_role
    from public.team_members tm
   where tm.team_id = team and tm.profile_id = member;

  if not found then
    raise exception 'That person is not a member of this team.' using errcode = '22023';
  end if;

  if v_role = 'leader' then
    raise exception 'Transfer the leadership before removing the team leader.'
      using errcode = '22023';
  end if;

  delete from public.team_members where team_id = team and profile_id = member;
end;
$$;

revoke execute on function public.remove_team_member(uuid, uuid) from public, anon;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;

-- ─── Transfer the leadership ──────────────────────────────────────────────
create or replace function public.transfer_team_leadership(team uuid, new_leader uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_leader uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to manage a team.' using errcode = '42501';
  end if;

  select t.leader_id into v_leader from public.teams t where t.id = team;

  if not found then
    raise exception 'That team does not exist.' using errcode = 'P0002';
  end if;

  if v_leader <> v_actor and not public.is_admin() then
    raise exception 'Only the team leader or an administrator can transfer the leadership.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.team_members
     where team_id = team and profile_id = new_leader
  ) then
    raise exception 'That person is not a member of this team.' using errcode = '22023';
  end if;

  update public.teams set leader_id = new_leader where id = team;

  update public.team_members set role = 'member' where team_id = team and role = 'leader';
  update public.team_members set role = 'leader'
   where team_id = team and profile_id = new_leader;
end;
$$;

revoke execute on function public.transfer_team_leadership(uuid, uuid) from public, anon;
grant execute on function public.transfer_team_leadership(uuid, uuid) to authenticated;

-- ─── The Weekly SYNTRIX Challenge framework ───────────────────────────────
create or replace function public.create_challenge_series(
  series_name text,
  series_slug text,
  series_description text default null,
  series_season integer default 1,
  series_starts_on date default null,
  series_ends_on date default null,
  series_status text default 'draft'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_name text := btrim(coalesce(series_name, ''));
  v_slug text := trim(both '-' from regexp_replace(lower(coalesce(series_slug, '')), '[^a-z0-9]+', '-', 'g'));
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to create a challenge series.' using errcode = '42501';
  end if;

  if not public.has_role(array['competition_organiser','admin','super_admin']) then
    raise exception 'Only competition organisers can create a challenge series.'
      using errcode = '42501';
  end if;

  if char_length(v_name) < 3 or char_length(v_name) > 120 then
    raise exception 'A series name must be between 3 and 120 characters.' using errcode = '22023';
  end if;

  if char_length(v_slug) < 3 or char_length(v_slug) > 80 then
    raise exception 'A series slug must be between 3 and 80 characters.' using errcode = '22023';
  end if;

  if series_status not in ('draft','active','completed','archived') then
    raise exception 'Unknown series status "%".', coalesce(series_status, '')
      using errcode = '22023';
  end if;

  if series_season is null or series_season < 1 or series_season > 100 then
    raise exception 'A season must be between 1 and 100.' using errcode = '22023';
  end if;

  if series_starts_on is not null and series_ends_on is not null and series_ends_on < series_starts_on then
    raise exception 'A series cannot end before it starts.' using errcode = '22023';
  end if;

  insert into public.challenge_series
    (name, slug, description, season, status, starts_on, ends_on, created_by)
  values
    (v_name, v_slug, nullif(btrim(coalesce(series_description, '')), ''), series_season,
     series_status, series_starts_on, series_ends_on, v_actor)
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'challenge.series_created',
    'challenge_series',
    v_id::text,
    jsonb_build_object('name', v_name, 'season', series_season, 'status', series_status)
  );

  return v_id;
end;
$$;

revoke execute on function public.create_challenge_series(text, text, text, integer, date, date, text)
  from public, anon;
grant execute on function public.create_challenge_series(text, text, text, integer, date, date, text)
  to authenticated;

create or replace function public.set_challenge_series_status(series uuid, new_status text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_current text;
  v_name text;
  v_owner uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to change a challenge series.' using errcode = '42501';
  end if;

  if new_status not in ('draft','active','completed','archived') then
    raise exception 'Unknown series status "%".', coalesce(new_status, '') using errcode = '22023';
  end if;

  select status, name, created_by into v_current, v_name, v_owner
    from public.challenge_series where id = series;

  if not found then
    raise exception 'That challenge series does not exist.' using errcode = 'P0002';
  end if;

  if v_owner <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can change this challenge series.'
      using errcode = '42501';
  end if;

  update public.challenge_series set status = new_status, updated_at = now() where id = series;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'challenge.series_status_' || new_status,
    'challenge_series',
    series::text,
    jsonb_build_object('from', v_current, 'to', new_status, 'name', v_name)
  );

  return new_status;
end;
$$;

revoke execute on function public.set_challenge_series_status(uuid, text) from public, anon;
grant execute on function public.set_challenge_series_status(uuid, text) to authenticated;

-- ─── Schedule a week ──────────────────────────────────────────────────────
create or replace function public.upsert_challenge_week(
  target_series uuid,
  week_no integer,
  week_title text,
  week_competition uuid default null,
  week_opens_at timestamptz default null,
  week_closes_at timestamptz default null,
  week_prize numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_title text := btrim(coalesce(week_title, ''));
  v_week uuid;
  v_prize numeric := coalesce(week_prize, 0);
  v_owner uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to schedule a challenge week.' using errcode = '42501';
  end if;

  select s.created_by into v_owner
    from public.challenge_series s where s.id = target_series;

  if not found then
    raise exception 'That challenge series does not exist.' using errcode = 'P0002';
  end if;

  if v_owner <> v_actor and not public.is_admin() then
    raise exception 'Only the organiser or an administrator can schedule a challenge week.'
      using errcode = '42501';
  end if;

  if week_no is null or week_no < 1 or week_no > 52 then
    raise exception 'A week number must be between 1 and 52.' using errcode = '22023';
  end if;

  if char_length(v_title) < 3 or char_length(v_title) > 160 then
    raise exception 'A week title must be between 3 and 160 characters.' using errcode = '22023';
  end if;

  if week_opens_at is null or week_closes_at is null then
    raise exception 'A challenge week needs an opening and a closing time.' using errcode = '22023';
  end if;

  if week_closes_at <= week_opens_at then
    raise exception 'A challenge week cannot close before it opens.' using errcode = '22023';
  end if;

  if v_prize < 0 then
    raise exception 'A weekly prize cannot be negative.' using errcode = '22023';
  end if;

  if week_competition is not null and not exists (
    select 1 from public.competitions where id = week_competition
  ) then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  -- One competition cannot run in two weeks of the same series.
  if week_competition is not null and exists (
    select 1
      from public.challenge_series_weeks w
     where w.series_id = target_series
       and w.competition_id = week_competition
       and w.week_number <> week_no
  ) then
    raise exception 'That competition is already scheduled in this series.' using errcode = '22023';
  end if;

  insert into public.challenge_series_weeks
    (series_id, week_number, title, competition_id, opens_at, closes_at, prize_ngn)
  values
    (target_series, week_no, v_title, week_competition, week_opens_at, week_closes_at, v_prize)
  on conflict (series_id, week_number)
  do update set title = excluded.title,
                competition_id = excluded.competition_id,
                opens_at = excluded.opens_at,
                closes_at = excluded.closes_at,
                prize_ngn = excluded.prize_ngn,
                updated_at = now()
  returning id into v_week;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'challenge.week_scheduled',
    'challenge_series_week',
    v_week::text,
    jsonb_build_object('series', target_series::text, 'week', week_no, 'title', v_title)
  );

  return v_week;
end;
$$;

revoke execute on function public.upsert_challenge_week(uuid, integer, text, uuid, timestamptz, timestamptz, numeric)
  from public, anon;
grant execute on function public.upsert_challenge_week(uuid, integer, text, uuid, timestamptz, timestamptz, numeric)
  to authenticated;

-- ─── Publish a competition ────────────────────────────────────────────────
-- The competition and its prize table are written in one transaction, so a
-- published competition always has the prizes it advertises.
create or replace function public.create_competition(
  comp_title text,
  comp_slug text,
  comp_problem_statement text,
  comp_metric text default 'rmse',
  comp_format text default 'CSV with columns: id, prediction',
  comp_deadline timestamptz default null,
  comp_starts_at timestamptz default null,
  comp_theme text default null,
  comp_background text default null,
  comp_objectives text default null,
  comp_rules text default null,
  comp_dataset_id uuid default null,
  comp_prize_description text default null,
  comp_participation_type text default 'individual',
  comp_max_team_size integer default 1,
  comp_prizes jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_title text := btrim(coalesce(comp_title, ''));
  v_slug text;
  v_metric text := btrim(coalesce(comp_metric, 'rmse'));
  v_direction text;
  v_type text := coalesce(comp_participation_type, 'individual');
  v_max integer := coalesce(comp_max_team_size, 1);
  v_status text;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to publish a competition.' using errcode = '42501';
  end if;

  if not public.has_role(array['competition_organiser','admin','super_admin']) then
    raise exception 'Only competition organisers can publish a competition.'
      using errcode = '42501';
  end if;

  if char_length(v_title) < 8 or char_length(v_title) > 180 then
    raise exception 'A competition title must be between 8 and 180 characters.'
      using errcode = '22023';
  end if;

  if char_length(btrim(coalesce(comp_problem_statement, ''))) < 60 then
    raise exception 'Describe the problem in at least 60 characters.' using errcode = '22023';
  end if;

  if v_metric not in ('rmse','mae','mse','mape','r2','accuracy','f1','auc') then
    raise exception 'Unknown evaluation metric "%".', v_metric using errcode = '22023';
  end if;

  v_direction := case
    when v_metric in ('rmse','mae','mse','mape') then 'minimize'
    else 'maximize'
  end;

  if v_type not in ('individual','team','both') then
    raise exception 'Unknown participation type "%".', v_type using errcode = '22023';
  end if;

  if v_max < 1 or v_max > 10 then
    raise exception 'A team may have between 1 and 10 members.' using errcode = '22023';
  end if;

  if v_type = 'individual' and v_max <> 1 then
    raise exception 'An individual-only competition cannot have a team size above one.'
      using errcode = '22023';
  end if;

  if v_type = 'team' and v_max < 2 then
    raise exception 'A team-only competition must allow at least two members.'
      using errcode = '22023';
  end if;

  if comp_deadline is null then
    raise exception 'Set a submission deadline.' using errcode = '22023';
  end if;

  if comp_starts_at is not null and comp_deadline <= comp_starts_at then
    raise exception 'The deadline must be after the opening time.' using errcode = '22023';
  end if;

  if comp_dataset_id is not null and not exists (
    select 1 from public.datasets where id = comp_dataset_id
  ) then
    raise exception 'That dataset does not exist.' using errcode = 'P0002';
  end if;

  -- A readable, unique slug.
  v_slug := trim(both '-' from regexp_replace(lower(coalesce(comp_slug, v_title)), '[^a-z0-9]+', '-', 'g'));
  if char_length(v_slug) < 3 then
    v_slug := 'competition';
  end if;
  v_slug := left(v_slug, 60) || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);

  -- A competition that starts later is announced; otherwise it is open.
  v_status := case
    when comp_starts_at is not null and comp_starts_at > now() then 'upcoming'
    else 'open'
  end;

  insert into public.competitions
    (title, slug, theme, problem_statement, background, objectives, rules,
     dataset_id, evaluation_metric, evaluation_direction, submission_format,
     starts_at, deadline, prize_description, participation_type, max_team_size,
     organiser_id, status)
  values
    (v_title, v_slug, nullif(btrim(coalesce(comp_theme, '')), ''),
     btrim(comp_problem_statement), nullif(btrim(coalesce(comp_background, '')), ''),
     nullif(btrim(coalesce(comp_objectives, '')), ''), nullif(btrim(coalesce(comp_rules, '')), ''),
     comp_dataset_id, v_metric, v_direction, btrim(coalesce(comp_format, 'CSV with columns: id, prediction')),
     comp_starts_at, comp_deadline, nullif(btrim(coalesce(comp_prize_description, '')), ''),
     v_type, v_max, v_actor, v_status)
  returning id into v_id;

  -- The prize table, written in the same transaction.
  if comp_prizes is not null and jsonb_typeof(comp_prizes) = 'array'
     and jsonb_array_length(comp_prizes) > 0 then
    perform public.set_competition_prizes(v_id, comp_prizes);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'competition.created',
    'competition',
    v_id::text,
    jsonb_build_object('title', v_title, 'metric', v_metric, 'status', v_status)
  );

  return v_id;
end;
$$;

revoke execute on function public.create_competition(
  text, text, text, text, text, timestamptz, timestamptz, text, text, text, text,
  uuid, text, text, integer, jsonb
) from public, anon;
grant execute on function public.create_competition(
  text, text, text, text, text, timestamptz, timestamptz, text, text, text, text,
  uuid, text, text, integer, jsonb
) to authenticated;

-- ─── Standings across a series ────────────────────────────────────────────
-- Points follow the usual placement scale: 10, 8, 6, 5, 4, 3, 2, then 1
-- for everybody else who scored.
--
-- The function is SECURITY DEFINER, so it cannot rely on the row-level
-- security of `challenge_series` to decide what a caller may see: a draft
-- series would otherwise leak its standings to an anonymous visitor. The
-- visibility rule is therefore repeated here.
create or replace function public.challenge_series_standings(series uuid)
returns table (
  rank bigint,
  display_name text,
  profile_id uuid,
  team_id uuid,
  total_points integer,
  weeks_entered integer,
  best_rank integer
)
language sql
stable
security definer
set search_path = public
as $$
  with visible_series as (
    select s.id
    from public.challenge_series s
    where s.id = series
      and (
        s.status in ('active','completed','archived')
        or s.created_by = auth.uid()
        or public.is_admin()
      )
  ),
  weeks as (
    select w.week_number, w.competition_id
    from public.challenge_series_weeks w
    where w.series_id in (select id from visible_series)
      and w.competition_id is not null
  ),
  scored as (
    select ws.week_number, lb.team_id, lb.profile_id, lb.display_name, lb.rank
    from weeks ws
    cross join lateral public.competition_leaderboard(ws.competition_id) lb
  ),
  points as (
    select
      s.week_number,
      s.team_id,
      s.profile_id,
      s.display_name,
      s.rank,
      case s.rank
        when 1 then 10
        when 2 then 8
        when 3 then 6
        when 4 then 5
        when 5 then 4
        when 6 then 3
        when 7 then 2
        else 1
      end as points
    from scored s
  ),
  totals as (
    select
      p.team_id,
      p.profile_id,
      -- `max()` is not defined for uuid, so the display name is the only
      -- aggregate taken; the two identifiers are grouping keys.
      max(p.display_name) as display_name,
      sum(p.points)::integer as total_points,
      count(distinct p.week_number)::integer as weeks_entered,
      min(p.rank)::integer as best_rank
    from points p
    group by p.team_id, p.profile_id
  )
  select
    row_number() over (
      order by t.total_points desc, t.best_rank asc, t.weeks_entered desc
    ) as rank,
    t.display_name,
    t.profile_id,
    t.team_id,
    t.total_points,
    t.weeks_entered,
    t.best_rank
  from totals t
  order by 1;
$$;

grant execute on function public.challenge_series_standings(uuid) to anon, authenticated;

-- ─── Everything the participant dashboard needs, in one call ──────────────
-- Rank, prize, winner, archive state and series context for every
-- competition the member has entered — with the best score taken in the
-- right direction for the metric.
create or replace function public.my_competition_overview()
returns table (
  competition_id uuid,
  competition_slug text,
  competition_title text,
  competition_status text,
  evaluation_metric text,
  evaluation_direction text,
  best_score numeric,
  rank bigint,
  total_ranked bigint,
  submission_count bigint,
  last_submission_at timestamptz,
  team_id uuid,
  team_name text,
  prize_label text,
  prize_amount_ngn numeric,
  prize_position integer,
  is_winner boolean,
  winner_rank integer,
  certificate_code text,
  series_id uuid,
  series_name text,
  series_slug text,
  series_week integer,
  series_week_title text
)
language sql
stable
security definer
set search_path = public
as $$
  with my_teams as (
    select tm.team_id, t.competition_id, t.name
    from public.team_members tm
    join public.teams t on t.id = tm.team_id
    where tm.profile_id = auth.uid()
  ),
  my_comps as (
    select distinct cp.competition_id
    from public.competition_participants cp
    where cp.profile_id = auth.uid()
       or cp.team_id in (select team_id from my_teams)
  ),
  boards as (
    select mc.competition_id, lb.*
    from my_comps mc
    cross join lateral public.competition_leaderboard(mc.competition_id) lb
  ),
  mine as (
    select distinct on (b.competition_id) b.*
    from boards b
    where b.profile_id = auth.uid()
       or b.team_id in (select team_id from my_teams)
    order by b.competition_id, b.rank
  ),
  totals as (
    select b.competition_id, count(*)::bigint as total_ranked
    from boards b
    group by b.competition_id
  ),
  winners as (
    select distinct on (w.competition_id)
           w.competition_id, w.rank, w.profile_id, w.team_id
    from public.competition_winners w
    where w.profile_id = auth.uid()
       or w.team_id in (select team_id from my_teams)
    order by w.competition_id, w.rank
  ),
  certs as (
    select c.competition_id, c.profile_id, c.rank, c.code
    from public.certificates c
    where c.profile_id = auth.uid()
  ),
  series_ctx as (
    select distinct on (w.competition_id)
           w.competition_id, w.series_id, w.week_number, w.title
    from public.challenge_series_weeks w
    join public.challenge_series s on s.id = w.series_id
    where w.competition_id is not null
      and (
        s.status in ('active','completed','archived')
        or s.created_by = auth.uid()
        or public.is_admin()
      )
    order by w.competition_id, w.week_number
  )
  select
    c.id,
    c.slug,
    c.title,
    c.status,
    c.evaluation_metric,
    c.evaluation_direction,
    m.best_score,
    m.rank,
    t.total_ranked,
    m.submission_count,
    m.last_submission_at,
    m.team_id,
    mt.name,
    p.label,
    p.amount_ngn,
    p.position,
    (w.rank is not null),
    w.rank,
    ce.code,
    sx.series_id,
    s.name,
    s.slug,
    sx.week_number,
    sx.title
  from my_comps mc
  join public.competitions c on c.id = mc.competition_id
  left join mine m on m.competition_id = c.id
  left join totals t on t.competition_id = c.id
  left join my_teams mt on mt.team_id = m.team_id
  left join public.competition_prizes p
    on p.competition_id = c.id and p.position = m.rank
  left join winners w
    on w.competition_id = c.id
   and (w.profile_id = auth.uid() or w.team_id in (select team_id from my_teams))
  left join certs ce
    on ce.competition_id = c.id and ce.rank = w.rank and ce.profile_id = auth.uid()
  left join series_ctx sx on sx.competition_id = c.id
  left join public.challenge_series s on s.id = sx.series_id
  order by c.status, c.created_at desc;
$$;

grant execute on function public.my_competition_overview() to authenticated;

-- ─── A public profile reports one row per competition ────────────────────
-- The old function reported one row per leaderboard entry, so a member who
-- competed both alone and with a team saw the same competition twice.
create or replace function public.profile_competition_results(target_profile uuid)
returns table (
  competition_id uuid,
  competition_slug text,
  competition_title text,
  competition_status text,
  evaluation_metric text,
  evaluation_direction text,
  best_score numeric,
  rank bigint,
  total_ranked bigint,
  submission_count bigint,
  last_submission_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with my_teams as (
    select tm.team_id
    from public.team_members tm
    where tm.profile_id = target_profile
  ),
  my_competitions as (
    select distinct cp.competition_id
    from public.competition_participants cp
    where cp.profile_id = target_profile
       or cp.team_id in (select team_id from my_teams)
  ),
  boards as (
    select mc.competition_id, lb.*
    from my_competitions mc
    cross join lateral public.competition_leaderboard(mc.competition_id) lb
  ),
  mine as (
    select distinct on (b.competition_id) b.*
    from boards b
    where b.profile_id = target_profile
       or b.team_id in (select team_id from my_teams)
    order by b.competition_id, b.rank
  )
  select
    c.id,
    c.slug,
    c.title,
    c.status,
    c.evaluation_metric,
    c.evaluation_direction,
    m.best_score,
    m.rank,
    (select count(*) from boards b where b.competition_id = m.competition_id),
    m.submission_count,
    m.last_submission_at
  from mine m
  join public.competitions c on c.id = m.competition_id
  where c.status in ('upcoming','open','closed','judging','completed','archived')
     or c.organiser_id = target_profile
  order by m.rank asc nulls last, m.last_submission_at desc nulls last;
$$;

grant execute on function public.profile_competition_results(uuid) to anon, authenticated;

-- ─── A competition certificate must be backed by an announced winner ──────
-- The old check only verified that the competition existed. Now the
-- certificate must correspond to a winner the platform actually announced.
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

  -- Course certificates must be backed by a passing attempt on that
  -- course's assessment.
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

    -- One certificate per course.
    if exists (
      select 1 from public.certificates c
      where c.profile_id = new.profile_id and c.course_id = new.course_id
    ) then
      raise exception 'A certificate for this course has already been issued.'
        using errcode = '42501';
    end if;
  end if;

  -- Competition certificates are issued by the announcement flow, which
  -- records the winner first. A certificate that does not match an
  -- announced winner is refused.
  if new.course_id is null and new.competition_id is not null then
    if not exists (select 1 from public.competitions c where c.id = new.competition_id) then
      raise exception 'That competition does not exist.' using errcode = '23503';
    end if;

    if not exists (
      select 1
        from public.competition_winners w
       where w.competition_id = new.competition_id
         and (
           w.profile_id = new.profile_id
           or w.team_id in (
             select tm.team_id from public.team_members tm where tm.profile_id = new.profile_id
           )
         )
    ) then
      raise exception 'A competition certificate requires an announced winner.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists "certificates_require_evidence" on public.certificates;
create trigger "certificates_require_evidence"
  before insert on public.certificates
  for each row execute function public.enforce_certificate_evidence();

revoke execute on function public.enforce_certificate_evidence() from public, anon, authenticated;
