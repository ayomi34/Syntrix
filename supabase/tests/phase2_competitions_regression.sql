-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Phase 2 competition regression suite
--
-- This file is a test, not a migration. It runs against the live database
-- and asserts the rules that Phase 2 moved into the database:
--
--   * registration is decided by the database, not by the browser;
--   * teams cannot be larger than the competition allows;
--   * a competition's state follows the platform's transition graph;
--   * a submission is admitted only by a registered member, only while the
--     competition is open and before the deadline, and never with a score
--     attached;
--   * a score is attached only while the competition can still be scored
--     for, and only to a member who is still in the competition;
--   * a win names exactly one holder, and the holder cannot be deleted
--     while the win stands;
--   * the published reputation rules are paid exactly once each — the
--     entry, the top ten and the winner;
--   * a team that wins receives a certificate for every member, and the
--     team's own record survives the members leaving it.
--
-- Run it with the Supabase SQL runner or the CLI:
--
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
--       -f supabase/tests/phase2_competitions_regression.sql
--
-- Every check prints PASS or FAIL. The script finishes by removing its
-- temporary rows and reports whether anything was left behind.
--
-- ─── A note on roles ─────────────────────────────────────────────────────
-- The runner connects as the platform role. `is_platform_write()` is true
-- for that role, so a test that only sets the JWT claims would still be
-- running as the platform and would prove nothing. Each block therefore
-- does BOTH `set local role authenticated` (so the database treats the
-- session as an ordinary member) and sets the claims (so `auth.uid()`
-- identifies that member).
--
-- The blocks that run as the platform clear the claims as well, so that
-- `auth.uid()` is empty there and the platform's own functions behave as
-- they would for a service-role caller.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Test fixtures ───────────────────────────────────────────────────────
-- Inserting into `auth.users` fires the platform's own profile trigger, so
-- the profile rows already exist by the time we get here. The roles are
-- then set by the platform, which is the only way a role may be granted.
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'comp-organiser@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"comp_organiser","full_name":"Competition Organiser"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'comp-member@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"comp_member","full_name":"Competition Member"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'comp-teammate@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"comp_teammate","full_name":"Competition Teammate"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'comp-outsider@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"comp_outsider","full_name":"Competition Outsider"}', now(), now())
on conflict (id) do nothing;

update public.profiles set role = 'competition_organiser'
 where id = 'bbbbbbbb-0000-4000-8000-000000000001';

-- The competitions the suite works with. They are created by the platform,
-- so the suite does not depend on the member-facing creation path to get
-- going.
insert into public.competitions
  (id, title, slug, problem_statement, evaluation_metric, evaluation_direction,
   submission_format, deadline, participation_type, max_team_size, organiser_id, status)
values
  ('bbbbbbbb-0000-4000-8000-000000000010', 'REGRESSION Individual Competition', 'regression-individual-competition',
   'A temporary individual competition used by the Phase 2 competition regression suite.',
   'rmse', 'minimize', 'CSV with columns: id, prediction', now() + interval '30 days',
   'individual', 1, 'bbbbbbbb-0000-4000-8000-000000000001', 'open'),
  ('bbbbbbbb-0000-4000-8000-000000000011', 'REGRESSION Team Competition', 'regression-team-competition',
   'A temporary team competition used by the Phase 2 competition regression suite.',
   'rmse', 'minimize', 'CSV with columns: id, prediction', now() + interval '30 days',
   'team', 2, 'bbbbbbbb-0000-4000-8000-000000000001', 'open'),
  ('bbbbbbbb-0000-4000-8000-000000000012', 'REGRESSION Closed Competition', 'regression-closed-competition',
   'A temporary closed competition used by the Phase 2 competition regression suite.',
   'rmse', 'minimize', 'CSV with columns: id, prediction', now() + interval '30 days',
   'individual', 1, 'bbbbbbbb-0000-4000-8000-000000000004', 'closed'),
  ('bbbbbbbb-0000-4000-8000-000000000013', 'REGRESSION Expired Competition', 'regression-expired-competition',
   'A temporary expired competition used by the Phase 2 competition regression suite.',
   'rmse', 'minimize', 'CSV with columns: id, prediction', now() - interval '1 day',
   'individual', 1, 'bbbbbbbb-0000-4000-8000-000000000001', 'open'),
  ('bbbbbbbb-0000-4000-8000-000000000014', 'REGRESSION Maximize Competition', 'regression-maximize-competition',
   'A temporary maximise competition used by the Phase 2 competition regression suite.',
   'accuracy', 'maximize', 'CSV with columns: id, prediction', now() + interval '30 days',
   'individual', 1, 'bbbbbbbb-0000-4000-8000-000000000001', 'open')
on conflict (id) do nothing;

-- The results are collected in a table rather than raised as notices, so
-- the suite produces the same machine-readable output under psql and under
-- a programmatic SQL runner.
drop table if exists public.competitions_regress_results;

create table public.competitions_regress_results (
  seq serial primary key,
  label text not null,
  passed boolean not null,
  detail text
);

-- The blocks that run as `authenticated` need to be able to write to the
-- results table. The helper is therefore security-definer.
grant insert on public.competitions_regress_results to public;

create or replace function public.competitions_regression_record(label text, passed boolean, detail text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- A check that could not be evaluated is a failed check, not a passing one.
  insert into public.competitions_regress_results (label, passed, detail)
  values (label, coalesce(passed, false), detail);
end;
$$;

-- The platform signs in as nobody: `auth.uid()` is empty, so the platform's
-- own functions behave as they would for a service-role caller.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- The other members are entered in the competitions they will appear in.
insert into public.competition_participants (competition_id, profile_id)
values
  ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000003'),
  ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000004')
on conflict do nothing;

-- ═══════════════════════════════════════════════════════════════════════════
-- 1–12. Registration, teams and the entries a member may make
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
  v_count integer;
  v_team uuid;
begin
  -- 1. The member registers through the database, and it is recorded.
  perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000010');

  select count(*) into v_count
    from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010'
     and profile_id = 'bbbbbbbb-0000-4000-8000-000000000002';
  perform public.competitions_regression_record(
    'a member can register for an open competition', v_count = 1, 'rows=' || v_count);

  -- 2. Registering twice is refused.
  v_blocked := false;
  begin
    perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000010');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('a member cannot register twice', v_blocked);

  -- 3. A closed competition cannot be entered.
  v_blocked := false;
  begin
    perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000012');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('a closed competition cannot be entered', v_blocked);

  -- 4. An expired deadline cannot be entered.
  v_blocked := false;
  begin
    perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000013');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('an expired competition cannot be entered', v_blocked);

  -- 5. An individual-only competition cannot be entered through a team.
  v_blocked := false;
  begin
    perform public.create_competition_team('bbbbbbbb-0000-4000-8000-000000000010', 'Not Allowed Here');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('an individual competition cannot be entered through a team', v_blocked);

  -- 6. A team competition cannot be entered on one's own.
  v_blocked := false;
  begin
    perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000011');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('a team competition cannot be entered on its own', v_blocked);

  -- 7. A team is created, and the member leads it.
  v_team := public.create_competition_team('bbbbbbbb-0000-4000-8000-000000000011', 'Regression Squad');
  select count(*) into v_count
    from public.team_members tm
    join public.teams t on t.id = tm.team_id
   where t.id = v_team and tm.profile_id = 'bbbbbbbb-0000-4000-8000-000000000002'
     and tm.role = 'leader';
  perform public.competitions_regression_record(
    'a team is created with its leader', v_count = 1, 'rows=' || v_count);

  -- 8. The team is registered for the competition once.
  select count(*) into v_count
    from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011'
     and team_id = v_team;
  perform public.competitions_regression_record(
    'a team is registered for its competition', v_count = 1, 'rows=' || v_count);

  -- 9. A member cannot join a team they are already in.
  v_blocked := false;
  begin
    perform public.join_competition_team(v_team);
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('a member cannot join their own team again', v_blocked);

  -- The member enters the second competition they may enter.
  perform public.register_competition('bbbbbbbb-0000-4000-8000-000000000014');

  -- The entries are made through the database, which decides the team
  -- the member belongs to.
  perform public.create_submission(
    'bbbbbbbb-0000-4000-8000-000000000010',
    'regression/member-min.csv', 'member-min.csv', 10);
  perform public.create_submission(
    'bbbbbbbb-0000-4000-8000-000000000014',
    'regression/member-max.csv', 'member-max.csv', 10);

  -- 10. The member may enter an entry for each competition they entered.
  select count(*) into v_count from public.submissions where file_path like 'regression/member-%';
  perform public.competitions_regression_record(
    'a registered member may enter an entry', v_count = 2, 'rows=' || v_count);
end;
$$;

-- The teammate joins the team as a second member.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  v_count integer;
  v_team uuid;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  perform public.join_competition_team(v_team);

  -- 11. A teammate joins the team as a second member.
  select count(*) into v_count from public.team_members where team_id = v_team;
  perform public.competitions_regression_record(
    'a teammate joins the team', v_count = 2, 'members=' || v_count);
end;
$$;

-- A third member is one too many.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
  v_team uuid;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  v_blocked := false;
  begin
    perform public.join_competition_team(v_team);
  exception when others then
    v_blocked := true;
  end;
  -- 12. A third member is one too many.
  perform public.competitions_regression_record('a team cannot grow past the maximum size', v_blocked);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 13–23. What the browser may not write directly
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
  v_count integer;
  v_status text;
  v_leader text;
  v_score numeric;
begin
  -- 13. A registration row cannot be written straight into the table.
  v_blocked := false;
  begin
    insert into public.competition_participants (competition_id, profile_id)
    values ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000002');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a member cannot write a registration row directly', v_blocked);

  -- 14. A team cannot be written straight into the table.
  v_blocked := false;
  begin
    insert into public.teams (competition_id, name, slug, leader_id)
    values ('bbbbbbbb-0000-4000-8000-000000000011', 'Browser Team', 'browser-team-regression',
            'bbbbbbbb-0000-4000-8000-000000000002');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a member cannot write a team row directly', v_blocked);

  -- 15. A team membership cannot be written straight into the table.
  v_blocked := false;
  begin
    insert into public.team_members (team_id, profile_id, role)
    select t.id, 'bbbbbbbb-0000-4000-8000-000000000002', 'member'
      from public.teams t
     where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a member cannot write a team membership directly', v_blocked);

  -- 16. A team membership cannot be deleted straight out of the table.
  --     Row-level security filters the row away rather than raising, so
  --     the check is on the membership that is still there.
  delete from public.team_members
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000003';
  select count(*) into v_count
    from public.team_members
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000003';
  perform public.competitions_regression_record(
    'a member cannot delete a team membership directly',
    v_count = 1, 'rows=' || v_count);

  -- 17. A registration row cannot be deleted straight out of the table.
  delete from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010'
     and profile_id = 'bbbbbbbb-0000-4000-8000-000000000002';
  select count(*) into v_count
    from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010'
     and profile_id = 'bbbbbbbb-0000-4000-8000-000000000002';
  perform public.competitions_regression_record(
    'a member cannot delete a registration row directly',
    v_count = 1, 'rows=' || v_count);

  -- 18. The state of a competition cannot be changed by a direct write.
  update public.competitions set status = 'closed'
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  select status into v_status from public.competitions
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'a member cannot change the state of a competition by a direct write',
    v_status = 'open', 'status=' || coalesce(v_status, 'null'));

  -- 19. The metric cannot be swapped by a direct write: it decides the
  --     order of the leaderboard.
  update public.competitions set evaluation_metric = 'accuracy',
         evaluation_direction = 'maximize'
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  select evaluation_direction into v_status from public.competitions
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'a member cannot change the metric of a competition by a direct write',
    v_status = 'minimize', 'direction=' || coalesce(v_status, 'null'));

  -- 20. The leader of a team cannot be changed by a direct write.
  update public.teams set leader_id = 'bbbbbbbb-0000-4000-8000-000000000004'
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  select leader_id::text into v_leader from public.teams
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'a member cannot change the leader of a team by a direct write',
    v_leader = 'bbbbbbbb-0000-4000-8000-000000000002', 'leader=' || coalesce(v_leader, 'null'));

  -- 21. A member may not write their own score.
  update public.submissions set score = 1.0, status = 'scored'
   where file_path = 'regression/member-max.csv';
  select score into v_score from public.submissions
   where file_path = 'regression/member-max.csv';
  perform public.competitions_regression_record(
    'a member cannot set their own score',
    v_score is null, 'score=' || coalesce(v_score::text, 'null'));

  -- 22. A member may not write their own entry into the table either.
  v_blocked := false;
  begin
    insert into public.submissions
      (competition_id, profile_id, file_path, file_name, file_size, status)
    values
      ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000002',
       'regression/direct.csv', 'direct.csv', 10, 'queued');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a member cannot write an entry directly', v_blocked);

  -- 23. A member cannot publish a competition.
  v_blocked := false;
  begin
    perform public.create_competition(
      'A Competition A Member Should Not Be Able To Publish',
      'member-published-competition',
      'This problem statement is deliberately longer than sixty characters so that it passes the length check.'
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record('a member cannot publish a competition', v_blocked);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 24–29. Who may enter, and what may be written
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
begin
  -- 24. A member who never registered cannot enter an entry.
  v_blocked := false;
  begin
    perform public.create_submission(
      'bbbbbbbb-0000-4000-8000-000000000014',
      'regression/outsider.csv', 'outsider.csv', 10);
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a member who is not registered cannot enter an entry', v_blocked);
end;
$$;

-- The admission rules hold for every writer, the scoring service
-- included. These checks run as the platform so that each rule is refused
-- on its own account and not because of the writer.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $$
declare
  v_blocked boolean;
  v_count integer;
begin
  -- 25. An entry cannot be written into a closed competition.
  v_blocked := false;
  begin
    insert into public.submissions
      (competition_id, profile_id, file_path, file_name, file_size, status)
    values
      ('bbbbbbbb-0000-4000-8000-000000000012', 'bbbbbbbb-0000-4000-8000-000000000002',
       'regression/closed.csv', 'closed.csv', 10, 'queued');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be written into a closed competition', v_blocked);

  -- 26. An entry cannot be written after the deadline.
  v_blocked := false;
  begin
    insert into public.submissions
      (competition_id, profile_id, file_path, file_name, file_size, status)
    values
      ('bbbbbbbb-0000-4000-8000-000000000013', 'bbbbbbbb-0000-4000-8000-000000000002',
       'regression/late.csv', 'late.csv', 10, 'queued');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be written after the deadline', v_blocked);

  -- 27. An entry cannot be written with a score already attached.
  v_blocked := false;
  begin
    insert into public.submissions
      (competition_id, profile_id, file_path, file_name, file_size, status, score)
    values
      ('bbbbbbbb-0000-4000-8000-000000000014', 'bbbbbbbb-0000-4000-8000-000000000002',
       'regression/forged.csv', 'forged.csv', 10, 'queued', 0.99);
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be written with a score already attached', v_blocked);

  -- 28. An entry cannot be written as already scored.
  v_blocked := false;
  begin
    insert into public.submissions
      (competition_id, profile_id, file_path, file_name, file_size, status)
    values
      ('bbbbbbbb-0000-4000-8000-000000000014', 'bbbbbbbb-0000-4000-8000-000000000002',
       'regression/prescored.csv', 'prescored.csv', 10, 'scored');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be written as already scored', v_blocked);

  -- 29. None of the refused entries was written.
  select count(*) into v_count
    from public.submissions
   where file_path in ('regression/closed.csv', 'regression/late.csv',
                       'regression/forged.csv', 'regression/prescored.csv',
                       'regression/outsider.csv', 'regression/direct.csv');
  perform public.competitions_regression_record(
    'none of the refused entries was written', v_count = 0, 'rows=' || v_count);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 30–37. Scoring, the leaderboard and the reputation the platform owes
--
-- The entries are scored while the competitions are still open, because
-- that is when an entry may be made at all.
-- ═══════════════════════════════════════════════════════════════════════════
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $$
declare
  v_count integer;
  v_rank bigint;
  v_score numeric;
  v_team uuid;
begin
  -- The rest of the entries are entered by the scoring service, which is
  -- the platform's own path.
  insert into public.submissions
    (competition_id, profile_id, file_path, file_name, file_size, status)
  values
    ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000003',
     'regression/teammate-min.csv', 'teammate-min.csv', 10, 'queued'),
    ('bbbbbbbb-0000-4000-8000-000000000010', 'bbbbbbbb-0000-4000-8000-000000000004',
     'regression/outsider-min.csv', 'outsider-min.csv', 10, 'queued');

  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  insert into public.submissions
    (competition_id, profile_id, team_id, file_path, file_name, file_size, status)
  values
    ('bbbbbbbb-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000002', v_team,
     'regression/team-a.csv', 'team-a.csv', 10, 'queued'),
    ('bbbbbbbb-0000-4000-8000-000000000011', 'bbbbbbbb-0000-4000-8000-000000000003', v_team,
     'regression/team-b.csv', 'team-b.csv', 10, 'queued');

  -- The scoring service scores the entries.
  update public.submissions set status = 'scored', score = 1.5, scored_at = now()
   where file_path = 'regression/member-min.csv';
  update public.submissions set status = 'scored', score = 0.5, scored_at = now()
   where file_path = 'regression/teammate-min.csv';
  update public.submissions set status = 'scored', score = 9.0, scored_at = now()
   where file_path = 'regression/outsider-min.csv';
  update public.submissions set status = 'scored', score = 0.75, scored_at = now()
   where file_path = 'regression/member-max.csv';
  update public.submissions set status = 'scored', score = 2.0, scored_at = now()
   where file_path = 'regression/team-a.csv';
  update public.submissions set status = 'scored', score = 3.0, scored_at = now()
   where file_path = 'regression/team-b.csv';

  -- 30. A scored entry earns the published entry reputation.
  select count(*) into v_count
    from public.reputation_ledger
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000002'
     and rule_key = 'competition_submission'
     and points = 20;
  perform public.competitions_regression_record(
    'a scored entry earns the published entry reputation',
    v_count = 3, 'awards=' || v_count);

  -- 31. Scoring the same entry again does not pay again.
  update public.submissions set status = 'scored', score = 1.6, scored_at = now()
   where file_path = 'regression/member-min.csv';
  select count(*) into v_count
    from public.reputation_ledger
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000002'
     and rule_key = 'competition_submission';
  perform public.competitions_regression_record(
    'the entry reputation is paid only once per competition',
    v_count = 3, 'awards=' || v_count);

  -- 32. A maximise leaderboard puts the higher score first.
  select rank, best_score into v_rank, v_score
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000014');
  perform public.competitions_regression_record(
    'a maximise leaderboard ranks the higher score first',
    v_rank = 1 and v_score = 0.75, 'rank=' || v_rank || ' score=' || v_score);

  -- 33. A minimise leaderboard puts the lower score first.
  select rank, best_score into v_rank, v_score
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000010');
  perform public.competitions_regression_record(
    'a minimise leaderboard ranks the lower score first',
    v_rank = 1 and v_score = 0.5, 'rank=' || v_rank || ' score=' || v_score);

  -- 34. A team whose members both submitted is one entry, not two.
  select count(*) into v_count
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000011');
  perform public.competitions_regression_record(
    'a team whose members both submitted is one leaderboard entry',
    v_count = 1, 'entries=' || v_count);

  -- 35. The score of a team is its best score.
  select best_score into v_score
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000011');
  perform public.competitions_regression_record(
    'the score of a team is its best score', v_score = 2.0, 'score=' || v_score);

  -- 36. The counters follow the rows that are really there.
  select participant_count into v_count
    from public.competitions where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'the participant counter counts the people who entered',
    v_count = 3, 'participants=' || v_count);

  -- 37. The entry counter counts the entries that are really there.
  select submission_count into v_count
    from public.competitions where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'the submission counter counts the entries that exist',
    v_count = 3, 'submissions=' || v_count);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 38–44. What the organiser may not do either
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
  v_status text;
begin
  -- 38. Winners cannot be announced while the competition is still open.
  v_blocked := false;
  begin
    perform public.announce_competition_winners(
      'bbbbbbbb-0000-4000-8000-000000000010',
      '[{"rank":1,"profile_id":"bbbbbbbb-0000-4000-8000-000000000002"}]'::jsonb
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'winners cannot be announced while a competition is still open', v_blocked);

  -- 39. The transition graph is the platform's.
  v_blocked := false;
  begin
    perform public.set_competition_status('bbbbbbbb-0000-4000-8000-000000000010', 'completed');
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a competition cannot jump from open to completed', v_blocked);

  -- 40. A legal transition goes through, and is recorded.
  perform public.set_competition_status('bbbbbbbb-0000-4000-8000-000000000010', 'closed');
  select status into v_status from public.competitions
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'an organiser can close a competition', v_status = 'closed', 'status=' || coalesce(v_status, 'null'));

  -- 41. The rules of a competition cannot be changed once it has entries.
  v_blocked := false;
  begin
    perform public.set_competition_rules(
      'bbbbbbbb-0000-4000-8000-000000000010', 'both', 5
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'the rules of a competition with entries cannot be changed', v_blocked);

  -- 42. A prize table can be set, and the headline figure follows.
  perform public.set_competition_prizes(
    'bbbbbbbb-0000-4000-8000-000000000010',
    '[{"position":1,"label":"First place","amount_ngn":250000},
      {"position":2,"label":"Second place","amount_ngn":100000}]'::jsonb
  );
  select prize_amount_ngn::text into v_status from public.competitions
   where id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'the headline prize figure is the total of the prize table',
    v_status = '350000.00', 'headline=' || coalesce(v_status, 'null'));

  -- 43. An organiser cannot change a competition they do not own.
  v_blocked := false;
  begin
    perform public.set_competition_prizes(
      'bbbbbbbb-0000-4000-8000-000000000012',
      '[{"position":1,"label":"Stolen","amount_ngn":1}]'::jsonb
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an organiser cannot change a competition they do not own', v_blocked);

  -- 44. The team competition is closed and given its prize table.
  perform public.set_competition_status('bbbbbbbb-0000-4000-8000-000000000011', 'closed');
  perform public.set_competition_prizes(
    'bbbbbbbb-0000-4000-8000-000000000011',
    '[{"position":1,"label":"First place","amount_ngn":150000}]'::jsonb
  );
  select prize_amount_ngn::text into v_status from public.competitions
   where id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'the prize table of the team competition is written',
    v_status = '150000.00', 'headline=' || coalesce(v_status, 'null'));
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 45–53. The winners, their certificates and the reputation they are owed
--
-- The individual competition is won by its first and second placed: the
-- lowest score wins, so the teammate with 0.5 is first and the member with
-- 1.5 is second.
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_team uuid;
  v_count integer;
  v_blocked boolean;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  -- The team competition is won by the team.
  perform public.announce_competition_winners(
    'bbbbbbbb-0000-4000-8000-000000000011',
    jsonb_build_array(jsonb_build_object('rank', 1, 'team_id', v_team))
  );

  -- The individual competition is won by its first and second placed.
  perform public.announce_competition_winners(
    'bbbbbbbb-0000-4000-8000-000000000010',
    jsonb_build_array(
      jsonb_build_object('rank', 1, 'profile_id', 'bbbbbbbb-0000-4000-8000-000000000003'),
      jsonb_build_object('rank', 2, 'profile_id', 'bbbbbbbb-0000-4000-8000-000000000002')
    )
  );

  -- 45. A prize cannot be awarded to somebody who did not place.
  v_blocked := false;
  begin
    perform public.announce_competition_winners(
      'bbbbbbbb-0000-4000-8000-000000000010',
      jsonb_build_array(
        jsonb_build_object('rank', 1, 'profile_id', 'bbbbbbbb-0000-4000-8000-000000000004')
      )
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a prize cannot be awarded to somebody who did not place', v_blocked);
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $$
declare
  v_count integer;
  v_audited boolean;
begin
  -- 46. Every member of a winning team receives a certificate.
  select count(*) into v_count
    from public.certificates
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'every member of a winning team receives a certificate',
    v_count = 2, 'certificates=' || v_count);

  -- 47. The win links to every certificate that proves it.
  select count(*) into v_count
    from public.competition_winner_certificates wc
    join public.competition_winners w on w.id = wc.winner_id
   where w.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'the win links to every certificate that proves it',
    v_count = 2, 'links=' || v_count);

  -- 48. The certificate carries the place and the prize.
  select count(*) into v_count
    from public.certificates
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011'
     and rank = 1
     and prize_amount_ngn = 150000
     and prize_label = 'First place';
  perform public.competitions_regression_record(
    'a winner certificate carries the place and the prize',
    v_count = 2, 'certificates=' || v_count);

  -- 49. The winner of the individual competition earns the published winner
  --     reputation.
  select count(*) into v_count
    from public.reputation_ledger
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000003'
     and rule_key = 'competition_winner'
     and points = 150
     and source_id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'the winner earns the published winner reputation',
    v_count = 1, 'awards=' || v_count);

  -- 50. Every member of a winning team earns it.
  select count(*) into v_count
    from public.reputation_ledger
   where rule_key = 'competition_winner'
     and points = 150
     and source_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'every member of a winning team earns the winner reputation',
    v_count = 2, 'awards=' || v_count);

  -- 51. A place in the top ten earns the published top-ten reputation.
  select count(*) into v_count
    from public.reputation_ledger
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000002'
     and rule_key = 'competition_top_10'
     and points = 60
     and source_id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'a place in the top ten earns the published top-ten reputation',
    v_count = 1, 'awards=' || v_count);

  -- 52. A place that was not announced earns no placement reputation.
  select count(*) into v_count
    from public.reputation_ledger
   where profile_id = 'bbbbbbbb-0000-4000-8000-000000000004'
     and rule_key in ('competition_winner', 'competition_top_10');
  perform public.competitions_regression_record(
    'a place that was not announced earns no placement reputation',
    v_count = 0, 'awards=' || v_count);

  -- 53. The change of state is recorded in the platform's audit trail.
  --     That trail is the platform's own record, so it is read here, as
  --     the platform: an ordinary member may not read it, and this check
  --     is about the record itself, not about who may see it.
  select exists (
    select 1 from public.audit_logs
     where action = 'competition.status_closed'
       and entity_id = 'bbbbbbbb-0000-4000-8000-000000000010'
       and actor_id = 'bbbbbbbb-0000-4000-8000-000000000001'
  ) into v_audited;
  perform public.competitions_regression_record(
    'the change of state is audited in the database', v_audited);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 54–57. A team's own record survives its members leaving
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  v_team uuid;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  perform public.leave_competition_team(v_team);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_team uuid;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  perform public.leave_competition_team(v_team);
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $$
declare
  v_count integer;
begin
  -- 54. The team itself is still there: its record is not thrown away.
  select count(*) into v_count
    from public.teams
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';
  perform public.competitions_regression_record(
    'a team keeps its record when its members leave', v_count = 1, 'rows=' || v_count);

  -- 55. Its entries still belong to the team.
  select count(*) into v_count
    from public.submissions
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011'
     and team_id is not null;
  perform public.competitions_regression_record(
    'the entries of a team stay attributed to the team',
    v_count = 2, 'rows=' || v_count);

  -- 56. The team is no longer entered in the competition.
  select count(*) into v_count
    from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000011'
     and team_id is not null;
  perform public.competitions_regression_record(
    'a team with no members is no longer entered in the competition',
    v_count = 0, 'rows=' || v_count);

  -- 57. The team is still on the leaderboard with its score.
  select count(*) into v_count
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000011');
  perform public.competitions_regression_record(
    'a team that has lost its members is still on the leaderboard',
    v_count = 1, 'entries=' || v_count);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 58–62. The read side: what the member and the public may see
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_count integer;
begin
  -- 58. The participant dashboard reports the competitions the member entered.
  select count(*) into v_count
    from public.my_competition_overview()
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010';
  perform public.competitions_regression_record(
    'the participant dashboard reports the competitions the member entered',
    v_count = 1, 'rows=' || v_count);

  -- 59. The public profile reports one row per competition.
  select count(*) into v_count
    from public.profile_competition_results('bbbbbbbb-0000-4000-8000-000000000002');
  perform public.competitions_regression_record(
    'a public profile reports one row per competition',
    v_count = 2, 'rows=' || v_count);

  -- 60. The prize for the place the member took is reported.
  select count(*) into v_count
    from public.my_competition_overview()
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010'
     and prize_label = 'Second place';
  perform public.competitions_regression_record(
    'the prize for the place the member took is reported',
    v_count = 1, 'rows=' || v_count);
end;
$$;

-- An anonymous visitor may read a public leaderboard, but not a draft.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

update public.competitions set status = 'draft'
 where id = 'bbbbbbbb-0000-4000-8000-000000000014';

set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  v_count integer;
begin
  -- 61. An anonymous visitor can read a public leaderboard.
  select count(*) into v_count
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000010');
  perform public.competitions_regression_record(
    'an anonymous visitor can read a public leaderboard',
    v_count = 3, 'entries=' || v_count);

  -- 62. An anonymous visitor cannot read a draft leaderboard.
  select count(*) into v_count
    from public.competition_leaderboard('bbbbbbbb-0000-4000-8000-000000000014');
  perform public.competitions_regression_record(
    'an anonymous visitor cannot read a draft leaderboard',
    v_count = 0, 'entries=' || v_count);
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

update public.competitions set status = 'open'
 where id = 'bbbbbbbb-0000-4000-8000-000000000014';

-- ═══════════════════════════════════════════════════════════════════════════
-- 63–70. The shape of a win, and the moment a score is attached
-- ═══════════════════════════════════════════════════════════════════════════
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

do $$
declare
  v_blocked boolean;
  v_count integer;
  v_score numeric;
  v_team uuid;
begin
  select t.id into v_team
    from public.teams t
   where t.competition_id = 'bbbbbbbb-0000-4000-8000-000000000011';

  -- 63. A win cannot name a profile and a team at once.
  v_blocked := false;
  begin
    insert into public.competition_winners (competition_id, rank, profile_id, team_id)
    values ('bbbbbbbb-0000-4000-8000-000000000010', 90,
            'bbbbbbbb-0000-4000-8000-000000000003', v_team);
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a win cannot name a profile and a team at once', v_blocked);

  -- 64. A win cannot name nobody.
  v_blocked := false;
  begin
    insert into public.competition_winners (competition_id, rank, profile_id, team_id)
    values ('bbbbbbbb-0000-4000-8000-000000000010', 91, null, null);
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'a win cannot name nobody', v_blocked);

  -- 65. The holder of a win cannot be deleted while the win stands: the
  --     win has to be resolved first.
  v_blocked := false;
  begin
    delete from public.profiles where id = 'bbbbbbbb-0000-4000-8000-000000000003';
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'the holder of a win cannot be deleted while the win stands', v_blocked);

  -- 66. ... and the registration that came with the win is still there.
  select count(*) into v_count
    from public.competition_participants
   where competition_id = 'bbbbbbbb-0000-4000-8000-000000000010'
     and profile_id = 'bbbbbbbb-0000-4000-8000-000000000003';
  perform public.competitions_regression_record(
    'the registration of the holder of a win survives the refused deletion',
    v_count = 1, 'rows=' || v_count);

  -- 67. An entry cannot be scored once the competition has been withdrawn.
  update public.competitions set status = 'archived'
   where id = 'bbbbbbbb-0000-4000-8000-000000000014';
  v_blocked := false;
  begin
    update public.submissions set status = 'scored', score = 0.5, scored_at = now()
     where file_path = 'regression/member-max.csv';
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be scored once the competition has been withdrawn', v_blocked);
  update public.competitions set status = 'open'
   where id = 'bbbbbbbb-0000-4000-8000-000000000014';

  -- 68. An entry cannot be scored once the member who made it has left the
  --     team they made it with.
  v_blocked := false;
  begin
    update public.submissions set status = 'scored', score = 1.0, scored_at = now()
     where file_path = 'regression/team-a.csv';
  exception when others then
    v_blocked := true;
  end;
  perform public.competitions_regression_record(
    'an entry cannot be scored once the member has left the team', v_blocked);

  -- 69. The score that was already attached is untouched.
  select score into v_score from public.submissions
   where file_path = 'regression/team-a.csv';
  perform public.competitions_regression_record(
    'the score that was already attached is untouched',
    v_score = 2.0, 'score=' || v_score);

  -- 70. The guards can see the writer: no guard trigger that reads the
  --     platform signal may be a definer function.
  select count(*) into v_count
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and p.prorettype = 'trigger'::regtype
     and p.prosrc ilike '%is_platform_write%';
  perform public.competitions_regression_record(
    'every guard that reads the platform signal can see the writer',
    v_count = 0, 'definer guards=' || v_count);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 71–73. Publishing a competition the way the browser does
-- ═══════════════════════════════════════════════════════════════════════════
-- The organiser publishes a competition through the database, with its prize
-- table, exactly as the browser now does.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_count integer;
  v_headline text;
  v_slug text;
begin
  perform public.create_competition(
    'A Regression Competition Published Through The Database',
    'regression-published-competition',
    'This problem statement is deliberately longer than sixty characters so that it passes the length check.',
    'rmse',
    'CSV with columns: id, prediction',
    now() + interval '30 days',
    null,
    null,
    null,
    null,
    null,
    null,
    'A prize table is written with the competition.',
    'individual',
    1,
    '[{"position":1,"label":"First place","amount_ngn":250000}]'::jsonb
  );

  select slug, prize_amount_ngn::text into v_slug, v_headline
    from public.competitions
   where slug like 'regression-published-competition%';

  -- 71. An organiser can publish a competition through the database.
  perform public.competitions_regression_record(
    'an organiser can publish a competition through the database',
    v_slug is not null, 'slug=' || coalesce(v_slug, 'null'));

  -- 72. The prize table is written with it, and the headline follows.
  perform public.competitions_regression_record(
    'the prize table of a published competition is written',
    v_headline = '250000.00', 'headline=' || coalesce(v_headline, 'null'));

  -- 73. The prize table itself holds the prize that was given.
  select count(*) into v_count
    from public.competition_prizes
   where competition_id in (select id from public.competitions where slug like 'regression-published-competition%');
  perform public.competitions_regression_record(
    'the prize table holds the prize that was given',
    v_count = 1, 'prizes=' || v_count);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- Cleanup
-- ═══════════════════════════════════════════════════════════════════════════
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

delete from public.notifications
 where profile_id in ('bbbbbbbb-0000-4000-8000-000000000001',
                      'bbbbbbbb-0000-4000-8000-000000000002',
                      'bbbbbbbb-0000-4000-8000-000000000003',
                      'bbbbbbbb-0000-4000-8000-000000000004');
delete from public.reputation_ledger
 where profile_id in ('bbbbbbbb-0000-4000-8000-000000000001',
                      'bbbbbbbb-0000-4000-8000-000000000002',
                      'bbbbbbbb-0000-4000-8000-000000000003',
                      'bbbbbbbb-0000-4000-8000-000000000004');
delete from public.audit_logs
 where actor_id in ('bbbbbbbb-0000-4000-8000-000000000001',
                    'bbbbbbbb-0000-4000-8000-000000000002',
                    'bbbbbbbb-0000-4000-8000-000000000003',
                    'bbbbbbbb-0000-4000-8000-000000000004')
    or entity_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                     'bbbbbbbb-0000-4000-8000-000000000011',
                     'bbbbbbbb-0000-4000-8000-000000000012',
                     'bbbbbbbb-0000-4000-8000-000000000013',
                     'bbbbbbbb-0000-4000-8000-000000000014');
delete from public.competition_winner_certificates
 where winner_id in (select id from public.competition_winners
                      where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                                               'bbbbbbbb-0000-4000-8000-000000000011'));
delete from public.certificates
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011');
delete from public.competition_winners
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011');
delete from public.competition_prizes
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011');
delete from public.submissions
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011',
                          'bbbbbbbb-0000-4000-8000-000000000012',
                          'bbbbbbbb-0000-4000-8000-000000000013',
                          'bbbbbbbb-0000-4000-8000-000000000014');
delete from public.team_members
 where profile_id in ('bbbbbbbb-0000-4000-8000-000000000002',
                      'bbbbbbbb-0000-4000-8000-000000000003');
delete from public.teams
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011',
                          'bbbbbbbb-0000-4000-8000-000000000012',
                          'bbbbbbbb-0000-4000-8000-000000000013',
                          'bbbbbbbb-0000-4000-8000-000000000014');
delete from public.competition_participants
 where competition_id in ('bbbbbbbb-0000-4000-8000-000000000010',
                          'bbbbbbbb-0000-4000-8000-000000000011',
                          'bbbbbbbb-0000-4000-8000-000000000012',
                          'bbbbbbbb-0000-4000-8000-000000000013',
                          'bbbbbbbb-0000-4000-8000-000000000014');
delete from public.competitions
 where id in ('bbbbbbbb-0000-4000-8000-000000000010',
              'bbbbbbbb-0000-4000-8000-000000000011',
              'bbbbbbbb-0000-4000-8000-000000000012',
              'bbbbbbbb-0000-4000-8000-000000000013',
              'bbbbbbbb-0000-4000-8000-000000000014');
delete from public.competitions where slug like 'regression-published-competition%';
delete from public.profiles
 where id in ('bbbbbbbb-0000-4000-8000-000000000001',
              'bbbbbbbb-0000-4000-8000-000000000002',
              'bbbbbbbb-0000-4000-8000-000000000003',
              'bbbbbbbb-0000-4000-8000-000000000004');
delete from auth.users
 where id in ('bbbbbbbb-0000-4000-8000-000000000001',
              'bbbbbbbb-0000-4000-8000-000000000002',
              'bbbbbbbb-0000-4000-8000-000000000003',
              'bbbbbbbb-0000-4000-8000-000000000004');

-- ─── Results ─────────────────────────────────────────────────────────────
-- The residue check is folded into the same result set, so one run reports
-- everything. The results table and the helper are removed afterwards.
select
  'RESULT' as section,
  case when passed then 'PASS' else 'FAIL' end as result,
  label,
  coalesce(detail, '') as detail
from public.competitions_regress_results

union all

select
  'RESIDUE',
  'INFO',
  'nothing left behind',
  json_build_object(
    'auth_users', (select count(*) from auth.users where id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'profiles', (select count(*) from public.profiles where id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'competitions', (select count(*) from public.competitions where id::text like 'bbbbbbbb-0000-4000-8000-0000000000%' or slug like 'regression-%'),
    'teams', (select count(*) from public.teams where competition_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'submissions', (select count(*) from public.submissions where competition_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'certificates', (select count(*) from public.certificates where competition_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'prizes', (select count(*) from public.competition_prizes where competition_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'winners', (select count(*) from public.competition_winners where competition_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'reputation_ledger', (select count(*) from public.reputation_ledger where profile_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'audit_logs', (select count(*) from public.audit_logs where actor_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%'),
    'notifications', (select count(*) from public.notifications where profile_id::text like 'bbbbbbbb-0000-4000-8000-0000000000%')
  )::text

order by section, result, label;

drop function public.competitions_regression_record(text, boolean, text);
drop table public.competitions_regress_results;
