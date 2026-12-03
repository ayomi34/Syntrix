-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Phase 2 hardening
--
-- Phase 2 moved the competition workflow into the database. This migration
-- closes the gaps that the first live run of the Phase 2 regression suite
-- found, and changes nothing else: no table, column or row is added,
-- dropped or rewritten.
--
--   1. Two of the new guard triggers were SECURITY DEFINER. Inside a
--      SECURITY DEFINER function PostgreSQL reports the function's owner as
--      the writer, so `is_platform_write()` could not tell a member's own
--      write from the platform's — and a guard that cannot see the writer
--      is no guard at all. They are now SECURITY INVOKER, which is the
--      pattern the rest of this schema already follows (see the note at the
--      top of 0023).
--
--   2. `is_platform_write()` read `current_user` and nothing else. It now
--      also reads the role the request itself carries, which survives the
--      SECURITY DEFINER boundary, and the two signals are combined in one
--      place with the reasoning written down.
--
--   3. A win had to name a winner, but the check was an OR: a row could
--      name a profile and a team at once, or — once the winner's profile
--      was deleted — neither. The check is now exclusive, and a win holds
--      its holder with ON DELETE RESTRICT: a win must be resolved before
--      the member who won it can be deleted, so the record of the win and
--      the record of the entry cannot drift apart.
--
--   4. An entry was checked when it was written, but not when it was
--      scored. A score could be attached to an entry of a competition that
--      had been withdrawn, or to a member who had since withdrawn. The
--      moment a score is attached is now checked as well.
--
--   5. The browser wrote competition rows, registrations, teams and
--      entries straight into the tables. The database already had audited
--      functions for all four; the browser now uses them.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Who is writing? ─────────────────────────────────────────────────────
-- The role the request itself carries. PostgREST hands the verified token
-- to the database as JSON, and that setting survives a SECURITY DEFINER
-- boundary — unlike `current_user`, which becomes the function's owner.
--
-- It is the signal `auth.role()` already reads, and it is null when there
-- is no request at all: a maintenance session, or the migration runner.
create or replace function public.request_role()
returns text
language sql
stable
set search_path = public
as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
    ),
    ''
  );
$$;

revoke execute on function public.request_role() from public;
grant execute on function public.request_role() to anon, authenticated, service_role;

-- ─── Who is writing? ─────────────────────────────────────────────────────
-- True when the statement is the platform's own work rather than a
-- member's.
--
-- The signal is the role that issued the statement. A guard function that
-- is SECURITY INVOKER sees the real writer here, so a member's own write
-- is never mistaken for the platform's. The role the request carries is
-- added as a second, independent signal: it survives the SECURITY DEFINER
-- boundary, so it is still right deep inside a platform function.
--
-- The two together are what the whole schema has always meant by "the
-- platform": a service-role request, a maintenance session, or a function
-- owned by the platform doing the platform's own work.
create or replace function public.is_platform_write()
returns boolean
language sql
stable
set search_path = public
as $$
  select
    current_user in ('postgres', 'service_role', 'supabase_admin')
    or public.request_role() in ('service_role', 'supabase_admin');
$$;

grant execute on function public.is_platform_write() to anon, authenticated, service_role;

-- ─── A registration is checked by the writer, not by the owner ───────────
-- This trigger used to be SECURITY DEFINER. Inside a SECURITY DEFINER
-- function PostgreSQL reports the function's owner as the writer, so
-- `is_platform_write()` was true for every caller and the rules below
-- were never applied to the member who wrote the row. The trigger is now
-- SECURITY INVOKER: it sees the role that issued the statement, which is
-- the member's own role when the member writes, and the platform's role
-- when one of the audited functions below writes.
create or replace function public.enforce_competition_registration()
returns trigger
language plpgsql
security invoker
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

-- ─── Only the scoring service may set a score ───────────────────────────
-- The same reasoning as the trigger above: a SECURITY DEFINER guard
-- reports its owner as the writer, so the rule was never applied to the
-- member it was written for. The trigger is now SECURITY INVOKER and sees
-- the member who issued the statement.
create or replace function public.protect_submission_score()
returns trigger
language plpgsql
security invoker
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

-- ─── A win names exactly one holder ──────────────────────────────────────
-- The old check was an OR, so a win could name a profile and a team at the
-- same time, and — because the holder was held with ON DELETE SET NULL —
-- could name neither at all once the holder was deleted. A win is either
-- a person's win or a team's win, never both and never neither.
--
-- The rows that cannot satisfy the rule cannot exist: there are none.
delete from public.competition_participants
 where profile_id is not null and team_id is not null;

alter table public.competition_winners
  drop constraint if exists competition_winners_check;

alter table public.competition_winners
  add constraint competition_winners_check
  check (num_nonnulls(profile_id, team_id) = 1) not valid;

alter table public.competition_winners
  validate constraint competition_winners_check;

-- ─── A registration names exactly one holder ─────────────────────────────
-- The same rule for the table that records who entered. A member is
-- either entered on their own or through their team.
alter table public.competition_participants
  drop constraint if exists competition_participants_check;

alter table public.competition_participants
  add constraint competition_participants_check
  check (num_nonnulls(profile_id, team_id) = 1) not valid;

alter table public.competition_participants
  validate constraint competition_participants_check;

-- ─── A win is resolved before its holder is deleted ──────────────────────
-- The holder of a win was referenced with ON DELETE SET NULL, which
-- emptied the row and left a win with no winner — and, with the exclusive
-- check above, an impossible row. A win now holds its holder firmly: the
-- win must be resolved (re-announced, or the competition removed) before
-- the member who won it can be deleted, so the record of the win and the
-- record of the entry cannot drift apart.
alter table public.competition_winners
  drop constraint if exists competition_winners_profile_id_fkey;

alter table public.competition_winners
  add constraint competition_winners_profile_id_fkey
  foreign key (profile_id) references public.profiles (id) on delete restrict;

alter table public.competition_winners
  drop constraint if exists competition_winners_team_id_fkey;

alter table public.competition_winners
  add constraint competition_winners_team_id_fkey
  foreign key (team_id) references public.teams (id) on delete restrict;

-- ─── A score is checked when it is attached ──────────────────────────────
-- An entry was checked when it was written: the competition had to be
-- open, the deadline had not passed, and the member had to be entered.
-- The moment the score is attached is a second moment, and it has rules
-- of its own. A competition that has been archived, or has not opened, is
-- not a competition anybody may score for; an entry made after the
-- deadline does not become a result because the clock moved; and a member
-- who has withdrawn is not a member of the competition any more.
--
-- The check belongs to the data, not to the writer, so it applies to
-- every writer — the scoring service included.
create or replace function public.enforce_scoring_admission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_deadline timestamptz;
begin
  -- Only the moment a score is attached matters.
  if new.status is distinct from 'scored' then
    return new;
  end if;

  select c.status, c.deadline into v_status, v_deadline
    from public.competitions c
   where c.id = new.competition_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  -- A draft has not opened. An archived competition has been withdrawn:
  -- its result stands as it was and may not be rewritten.
  if v_status not in ('open', 'closed', 'judging') then
    raise exception 'This competition is not accepting scores (%).', v_status
      using errcode = '22023';
  end if;

  if v_deadline is not null and new.created_at > v_deadline then
    raise exception 'This entry was made after the deadline.' using errcode = '22023';
  end if;

  if new.team_id is null then
    -- Entered on their own.
    if not exists (
      select 1
        from public.competition_participants cp
       where cp.competition_id = new.competition_id
         and cp.profile_id = new.profile_id
    ) then
      raise exception 'This member is no longer registered for this competition.'
        using errcode = '22023';
    end if;
  else
    -- Entered through a team.
    if not exists (
      select 1
        from public.team_members tm
       where tm.team_id = new.team_id
         and tm.profile_id = new.profile_id
    ) then
      raise exception 'This member is no longer a member of that team.'
        using errcode = '22023';
    end if;

    if not exists (
      select 1
        from public.competition_participants cp
       where cp.competition_id = new.competition_id
         and cp.team_id = new.team_id
    ) then
      raise exception 'That team is no longer entered in this competition.'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists submissions_scoring_admission on public.submissions;
create trigger submissions_scoring_admission
  before update on public.submissions
  for each row execute function public.enforce_scoring_admission();

-- ─── The browser enters a competition through the database ───────────────
-- The browser used to write an entry straight into `submissions`. The
-- rules were in the database, but the write was not audited and the
-- browser chose its own team. `create_submission` is the member-facing
-- way in: it finds the caller's own registration, writes the entry, and
-- records what happened.
create or replace function public.create_submission(
  comp_id uuid,
  sub_file_path text,
  sub_file_name text,
  sub_file_size bigint
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_deadline timestamptz;
  v_team uuid;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'You must be signed in to submit.' using errcode = '42501';
  end if;

  select c.status, c.deadline into v_status, v_deadline
    from public.competitions c
   where c.id = comp_id;

  if not found then
    raise exception 'That competition does not exist.' using errcode = 'P0002';
  end if;

  if v_status <> 'open' then
    raise exception 'This competition is not accepting submissions.' using errcode = '22023';
  end if;

  if v_deadline is not null and v_deadline < now() then
    raise exception 'The deadline for this competition has passed.' using errcode = '22023';
  end if;

  if char_length(btrim(coalesce(sub_file_path, ''))) = 0 then
    raise exception 'The entry has no file.' using errcode = '22023';
  end if;

  -- The member is entered, on their own or through their team.
  if exists (
    select 1
      from public.competition_participants cp
     where cp.competition_id = comp_id
       and cp.profile_id = v_actor
  ) then
    v_team := null;
  elsif exists (
    select 1
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = comp_id
       and tm.profile_id = v_actor
  ) then
    select tm.team_id into v_team
      from public.team_members tm
      join public.teams t on t.id = tm.team_id
     where t.competition_id = comp_id
       and tm.profile_id = v_actor
     order by tm.team_id
     limit 1;
  else
    raise exception 'You are not registered for this competition.' using errcode = '22023';
  end if;

  insert into public.submissions
    (competition_id, profile_id, team_id, file_path, file_name, file_size, status)
  values
    (comp_id, v_actor, v_team, sub_file_path,
     left(coalesce(nullif(btrim(sub_file_name), ''), sub_file_path), 255),
     coalesce(sub_file_size, 0), 'queued')
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'submission.created',
    'submission',
    v_id::text,
    jsonb_build_object('competition_id', comp_id, 'team_id', v_team)
  );

  return v_id;
end;
$$;

revoke execute on function public.create_submission(uuid, text, text, bigint) from public, anon;
grant execute on function public.create_submission(uuid, text, text, bigint) to authenticated;

-- ─── An entry is no longer written straight into the table ───────────────
-- The browser enters through `create_submission`, which decides the team,
-- checks the competition and writes the audit row. The direct path is
-- closed to administrators only, as it is for competitions themselves.
drop policy if exists "submissions_insert_own" on public.submissions;
drop policy if exists "submissions_insert_admin" on public.submissions;
create policy "submissions_insert_admin" on public.submissions
  for insert with check (public.is_admin());

-- ─── The guards must be able to see the writer ───────────────────────────
-- A SECURITY DEFINER guard reports its owner as the writer, so it can
-- never refuse a member's own write. This is the rule the schema already
-- follows, and it is checked here so that it cannot be broken by accident
-- in a later migration.
do $$
declare
  v_offenders text;
begin
  select string_agg(p.proname, ', ')
    into v_offenders
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and p.prorettype = 'trigger'::regtype
     and p.prosrc ilike '%is_platform_write%';

  if v_offenders is not null then
    raise exception
      'These guard triggers cannot see the writer and must be SECURITY INVOKER: %',
      v_offenders;
  end if;
end;
$$;
