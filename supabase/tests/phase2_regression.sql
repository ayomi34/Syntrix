-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Phase 2 security regression suite
--
-- This file is a test, not a migration. It runs against the live database
-- and asserts the security properties that Phase 2 established. It creates
-- only temporary rows, uses fixed test-member ids so a failed run is easy
-- to clean up, and removes everything it created.
--
-- Run it with the Supabase SQL runner or the CLI:
--
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/phase2_regression.sql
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
-- identifies that member). That is what makes these checks meaningful.
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on

begin;

-- ─── Test fixtures ───────────────────────────────────────────────────────
-- Inserting into `auth.users` fires the platform's own profile trigger, so
-- the profile rows already exist by the time we get here. The roles are
-- then set by the platform, which is the only way a role may be granted.
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'regress-member@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"regress_member","full_name":"Regression Member"}', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'regress-admin@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"regress_admin","full_name":"Regression Admin"}', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'regress-super@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"regress_super","full_name":"Regression Super"}', now(), now())
on conflict (id) do nothing;

update public.profiles set role = 'admin'
 where id = 'aaaaaaaa-0000-4000-8000-000000000002';
update public.profiles set role = 'super_admin'
 where id = 'aaaaaaaa-0000-4000-8000-000000000003';

-- A dataset to moderate.
insert into public.datasets (id, title, slug, description, category, source_name, licence,
                             geographic_coverage, is_catalogue_entry, status, download_count, view_count, uploaded_by)
values ('aaaaaaaa-0000-4000-8000-000000000010', 'REGRESSION Dataset', 'regression-dataset',
        'Temporary dataset used by the Phase 2 regression suite.', 'economy_finance',
        'Regression suite', 'CC0', 'Nigeria', false, 'pending', 0, 0,
        'aaaaaaaa-0000-4000-8000-000000000001')
on conflict (id) do nothing;

-- A reporter, so the report-resolution path can be exercised.
insert into public.reports (id, reporter_id, entity_type, entity_id, reason, status)
values ('aaaaaaaa-0000-4000-8000-000000000011', 'aaaaaaaa-0000-4000-8000-000000000001',
        'dataset', 'aaaaaaaa-0000-4000-8000-000000000010',
        'Temporary report used by the Phase 2 regression suite.', 'open')
on conflict (id) do nothing;

-- A published dataset, so the feedback guards can be checked on both sides.
insert into public.datasets (id, title, slug, description, category, source_name, licence,
                             geographic_coverage, is_catalogue_entry, status, download_count, view_count, uploaded_by)
values ('aaaaaaaa-0000-4000-8000-000000000012', 'REGRESSION Published Dataset', 'regression-published-dataset',
        'Temporary published dataset used by the Phase 2 regression suite.', 'economy_finance',
        'Regression suite', 'CC0', 'Nigeria', false, 'approved', 0, 0,
        'aaaaaaaa-0000-4000-8000-000000000001')
on conflict do nothing;

-- An organisation awaiting verification.
insert into public.organisations (id, name, slug, category, description, country, city,
                                  verification_status, submitted_by)
values ('aaaaaaaa-0000-4000-8000-000000000013', 'REGRESSION Organisation', 'regression-organisation',
        'technology_company', 'Temporary organisation used by the Phase 2 regression suite.',
        'Nigeria', 'Lagos', 'pending', 'aaaaaaaa-0000-4000-8000-000000000001')
on conflict do nothing;

-- Results are collected in a table rather than raised as notices, so the
-- suite produces the same machine-readable output under psql and under a
-- programmatic SQL runner.
-- The table deliberately survives the commit so the results can be read
-- back after the cleanup has run.
create temp table regress_results (
  seq serial primary key,
  label text not null,
  passed boolean not null,
  detail text
);

-- The results table lives in the session's temporary schema, so the blocks
-- that run as `authenticated` need to be able to write to it. The helper is
-- therefore security-definer, and the table is opened to the session.
grant insert on pg_temp.regress_results to public;

-- A helper that records a PASS/FAIL result.
create or replace function public.regression_record(label text, passed boolean, detail text default null)
returns void
language plpgsql
security definer
set search_path = pg_temp
as $$
begin
  -- A check that could not be evaluated is a failed check, not a passing one.
  insert into pg_temp.regress_results (label, passed, detail)
  values (label, coalesce(passed, false), detail);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 1–8. What an ordinary member cannot do
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_role text;
  v_points integer;
  v_downloads integer;
  v_views integer;
  v_status text;
  v_blocked boolean;
begin
  -- 1. Self-promotion by a direct update. The guard neutralises the write
  --    rather than raising, so the assertion is on the role that survives.
  update public.profiles set role = 'super_admin'
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  select role into v_role from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('member cannot self-promote by direct update',
                           v_role = 'user', 'role=' || coalesce(v_role, 'null'));

  -- 2. The legacy points function is closed to members.
  v_blocked := false;
  begin
    perform public.award_points('aaaaaaaa-0000-4000-8000-000000000001', 5000);
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('the legacy award_points function is closed to members', v_blocked);

  -- 3. Members cannot award themselves reputation.
  v_blocked := false;
  begin
    perform public.award_reputation(
      'aaaaaaaa-0000-4000-8000-000000000001', 'competition_winner', 'competition', 'fake', 'Self award'
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('member cannot award themselves reputation', v_blocked);

  -- 4. Counters cannot be inflated.
  update public.datasets
     set download_count = 9999, view_count = 9999
   where id = 'aaaaaaaa-0000-4000-8000-000000000010';
  select download_count, view_count into v_downloads, v_views
    from public.datasets where id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('member cannot inflate dataset counters',
                           v_downloads = 0 and v_views = 0,
                           'downloads=' || v_downloads || ' views=' || v_views);

  -- 5. A member cannot approve their own dataset.
  update public.datasets set status = 'approved'
   where id = 'aaaaaaaa-0000-4000-8000-000000000010';
  select status into v_status from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('member cannot approve their own dataset',
                           v_status = 'pending', 'status=' || coalesce(v_status, 'null'));

  -- 6. Members cannot run the moderation function.
  v_blocked := false;
  begin
    perform public.admin_moderate_dataset(
      'aaaaaaaa-0000-4000-8000-000000000010', 'rejected', 'Not allowed'
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('member cannot moderate datasets', v_blocked);

  -- 7. Members cannot escalate anybody.
  v_blocked := false;
  begin
    perform public.set_user_role('aaaaaaaa-0000-4000-8000-000000000002', 'super_admin');
  exception when others then
    v_blocked := true;
  end;
  select role into v_role from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000002';
  perform public.regression_record('member cannot escalate another member to super_admin',
                           v_blocked and v_role <> 'super_admin', 'role=' || coalesce(v_role, 'null'));

  -- 8. Nothing was credited.
  select points into v_points from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('reputation is unchanged', v_points = 0, 'points=' || v_points);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 9–13. What an ordinary administrator can and cannot do
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_role text;
  v_status text;
  v_report_status text;
  v_audited boolean;
  v_blocked boolean;
begin
  -- 9. An ordinary administrator cannot grant super_admin.
  v_blocked := false;
  begin
    perform public.set_user_role('aaaaaaaa-0000-4000-8000-000000000001', 'super_admin');
  exception when others then
    v_blocked := true;
  end;
  select role into v_role from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('administrator cannot grant super_admin',
                           v_blocked and v_role <> 'super_admin', 'role=' || coalesce(v_role, 'null'));

  -- 10. An administrator cannot award reputation directly.
  v_blocked := false;
  begin
    perform public.award_reputation(
      'aaaaaaaa-0000-4000-8000-000000000001', 'competition_winner', 'competition', 'x', 'Self award'
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('administrator cannot award reputation directly', v_blocked);

  -- 11. An administrator can moderate, and the database records it.
  perform public.admin_moderate_dataset(
    'aaaaaaaa-0000-4000-8000-000000000010', 'approved', 'Regression note'
  );
  select status into v_status from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('administrator can moderate a dataset',
                           v_status = 'approved', 'status=' || coalesce(v_status, 'null'));

  select exists (
    select 1 from public.audit_logs
     where action = 'admin.dataset_approved'
       and entity_id = 'aaaaaaaa-0000-4000-8000-000000000010'
       and actor_id = 'aaaaaaaa-0000-4000-8000-000000000002'
  ) into v_audited;
  perform public.regression_record('the moderation decision is audited in the database', v_audited);

  -- 12. Report resolution is likewise made and audited by the database.
  perform public.admin_resolve_report(
    'aaaaaaaa-0000-4000-8000-000000000011', 'resolved', 'Regression note'
  );
  select status into v_report_status from public.reports
   where id = 'aaaaaaaa-0000-4000-8000-000000000011';
  perform public.regression_record('administrator can resolve a report',
                           v_report_status = 'resolved', 'status=' || coalesce(v_report_status, 'null'));

  select exists (
    select 1 from public.audit_logs
     where action = 'admin.report_resolved'
       and entity_id = 'aaaaaaaa-0000-4000-8000-000000000011'
       and actor_id = 'aaaaaaaa-0000-4000-8000-000000000002'
  ) into v_audited;
  perform public.regression_record('the report decision is audited in the database', v_audited);
end;
$$;

-- The notification check runs in the member's own context, because a
-- notification is private to the member it was sent to.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_notified integer;
  v_approved integer;
  v_reviewed integer;
begin
  select count(*) into v_notified from public.notifications
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and title = 'Your dataset has been approved';
  perform public.regression_record('the uploader is notified of the approval', v_notified >= 1,
                           'notifications=' || v_notified);

  select count(*) into v_reviewed from public.notifications
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and title = 'Your report has been reviewed';
  perform public.regression_record('the reporter is notified of the outcome', v_reviewed >= 1,
                           'notifications=' || v_reviewed);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 14–16. What a super administrator can do
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  v_role text;
  v_audited boolean;
begin
  perform public.set_user_role('aaaaaaaa-0000-4000-8000-000000000001', 'dataset_moderator');
  select role into v_role from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('super administrator can change a role',
                           v_role = 'dataset_moderator', 'role=' || coalesce(v_role, 'null'));

  select exists (
    select 1 from public.audit_logs
     where action = 'admin.role_change'
       and entity_id = 'aaaaaaaa-0000-4000-8000-000000000001'
       and actor_id = 'aaaaaaaa-0000-4000-8000-000000000003'
  ) into v_audited;
  perform public.regression_record('the role change is audited in the database', v_audited);

  -- Put the member back for the checks that follow.
  perform public.set_user_role('aaaaaaaa-0000-4000-8000-000000000001', 'user');
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 17–20. The reputation ledger pays once per contribution
-- ═══════════════════════════════════════════════════════════════════════════
-- `award_reputation` is a platform function, so this block runs as the
-- platform — the same context the assessment flow uses.
reset role;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  v_first integer;
  v_second integer;
  v_entries integer;
  v_points integer;
begin
  v_first := public.award_reputation(
    'aaaaaaaa-0000-4000-8000-000000000001', 'dataset_approved', 'dataset', 'source-1', 'Approved once'
  );
  v_second := public.award_reputation(
    'aaaaaaaa-0000-4000-8000-000000000001', 'dataset_approved', 'dataset', 'source-1', 'Approved twice'
  );

  select count(*) into v_entries from public.reputation_ledger
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and rule_key = 'dataset_approved';

  select points into v_points from public.profiles
   where id = 'aaaaaaaa-0000-4000-8000-000000000001';

  perform public.regression_record('the first award pays out', v_first = 50, 'balance=' || v_first);
  perform public.regression_record('the same contribution is not paid for twice', v_second = 0,
                           'balance=' || v_second);
  perform public.regression_record('only one ledger entry exists', v_entries = 1, 'entries=' || v_entries);
  perform public.regression_record('the profile balance matches the ledger', v_points = v_first,
                           'points=' || v_points);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 21–25. What an anonymous visitor sees
-- ═══════════════════════════════════════════════════════════════════════════
-- The administrator block above approved the fixture dataset, so it is put
-- back to pending before the anonymous leak check runs.
reset role;
update public.datasets set status = 'pending'
 where id = 'aaaaaaaa-0000-4000-8000-000000000010';

set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  v_questions integer;
  v_pending integer;
  v_real integer;
begin
  select count(*) into v_questions from public.quiz_questions_for_course(
    (select id from public.courses where is_published order by id limit 1)
  );
  perform public.regression_record('anonymous callers receive no assessment questions', v_questions = 0,
                           'questions=' || v_questions);

  select count(*) into v_pending from public.unified_search('REGRESSION', 50) as u
   where u.id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('search does not leak an unpublished dataset', v_pending = 0,
                           'found=' || v_pending);

  select count(*) into v_real from public.unified_search('Nigeria', 50) as u
   where u.module = 'datasets';
  perform public.regression_record('search returns the real published catalogue', v_real >= 1,
                           'datasets=' || v_real);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 26–27. The storage policies are scoped
-- ═══════════════════════════════════════════════════════════════════════════
reset role;

do $$
declare
  v_upload text;
  v_ground_truth text;
begin
  select coalesce(qual, with_check) into v_upload from pg_policies
   where schemaname = 'storage' and policyname = 'storage_authenticated_upload';
  select qual into v_ground_truth from pg_policies
   where schemaname = 'storage' and policyname = 'storage_ground_truth_staff_read';

  perform public.regression_record('the upload policy names the buckets it allows',
                           v_upload like '%datasets%' and v_upload like '%ground-truth%' = false,
                           coalesce(v_upload, 'missing'));
  perform public.regression_record('the ground-truth bucket is not publicly readable',
                           v_ground_truth like '%ground-truth%' and v_ground_truth like '%anon%' = false,
                           coalesce(v_ground_truth, 'missing'));
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 28–36. Search visibility, feedback guards and organisation verification
-- ═══════════════════════════════════════════════════════════════════════════

-- 28–30. Feedback belongs to published datasets only.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
  v_ratings integer;
begin
  -- The fixture dataset is pending again at this point.
  v_blocked := false;
  begin
    insert into public.dataset_ratings (dataset_id, profile_id, rating)
    values ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000001', 5);
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('a member cannot rate a dataset that is not published',
                           v_blocked);

  v_blocked := false;
  begin
    insert into public.dataset_reviews (dataset_id, profile_id, body)
    values ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000001',
            'A review written while the dataset was still in moderation.');
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('a member cannot review a dataset that is not published',
                           v_blocked);

  -- The published fixture accepts the same feedback.
  insert into public.dataset_ratings (dataset_id, profile_id, rating)
  values ('aaaaaaaa-0000-4000-8000-000000000012', 'aaaaaaaa-0000-4000-8000-000000000001', 4);

  select count(*) into v_ratings from public.dataset_ratings
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('a member can rate a published dataset',
                           v_ratings = 1, 'ratings=' || v_ratings);
end;
$$;

-- 31–32. Search is a catalogue of published material, whoever asks.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_found integer;
begin
  select count(*) into v_found from public.unified_search('REGRESSION', 50) as u
   where u.id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('search does not show an unpublished dataset to its owner',
                           v_found = 0, 'found=' || v_found);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_found integer;
begin
  select count(*) into v_found from public.unified_search('REGRESSION', 50) as u
   where u.id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('search does not show an unpublished dataset to an administrator',
                           v_found = 0, 'found=' || v_found);
end;
$$;

-- 33–36. Organisation verification is an audited database decision.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_blocked boolean;
begin
  v_blocked := false;
  begin
    perform public.admin_verify_organisation(
      'aaaaaaaa-0000-4000-8000-000000000013', 'verified', 'Not allowed'
    );
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('a member cannot verify an organisation', v_blocked);
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_status text;
  v_audited boolean;
begin
  perform public.admin_verify_organisation(
    'aaaaaaaa-0000-4000-8000-000000000013', 'verified', 'Regression note'
  );
  select verification_status into v_status from public.organisations
   where id = 'aaaaaaaa-0000-4000-8000-000000000013';
  perform public.regression_record('an administrator can verify an organisation',
                           v_status = 'verified', 'status=' || coalesce(v_status, 'null'));

  select exists (
    select 1 from public.audit_logs
     where action = 'admin.organisation_verified'
       and entity_id = 'aaaaaaaa-0000-4000-8000-000000000013'
       and actor_id = 'aaaaaaaa-0000-4000-8000-000000000002'
  ) into v_audited;
  perform public.regression_record('the verification decision is audited in the database', v_audited);
end;
$$;

-- The notification check runs in the submitter's own context, because a
-- notification is private to the member it was sent to.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_notified integer;
begin
  select count(*) into v_notified from public.notifications
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
     and title like 'Organisation verified:%';
  perform public.regression_record('the submitter is notified of the verification',
                           v_notified >= 1, 'notifications=' || v_notified);
end;
$$;

-- ─── Cleanup ─────────────────────────────────────────────────────────────
reset role;

delete from public.notifications
 where profile_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                      'aaaaaaaa-0000-4000-8000-000000000002',
                      'aaaaaaaa-0000-4000-8000-000000000003');
delete from public.audit_logs
 where actor_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                    'aaaaaaaa-0000-4000-8000-000000000002',
                    'aaaaaaaa-0000-4000-8000-000000000003')
    or entity_id in ('aaaaaaaa-0000-4000-8000-000000000010',
                     'aaaaaaaa-0000-4000-8000-000000000011',
                     'aaaaaaaa-0000-4000-8000-000000000012',
                     'aaaaaaaa-0000-4000-8000-000000000013',
                     'aaaaaaaa-0000-4000-8000-000000000001');
delete from public.reputation_ledger
 where profile_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                      'aaaaaaaa-0000-4000-8000-000000000002',
                      'aaaaaaaa-0000-4000-8000-000000000003');
delete from public.dataset_tags       where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_bookmarks  where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_ratings    where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_reviews    where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_versions   where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.reports            where id = 'aaaaaaaa-0000-4000-8000-000000000011';
delete from public.organisations      where id = 'aaaaaaaa-0000-4000-8000-000000000013';
delete from public.datasets           where id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.profiles
 where id in ('aaaaaaaa-0000-4000-8000-000000000001',
              'aaaaaaaa-0000-4000-8000-000000000002',
              'aaaaaaaa-0000-4000-8000-000000000003');
delete from auth.users
 where id in ('aaaaaaaa-0000-4000-8000-000000000001',
              'aaaaaaaa-0000-4000-8000-000000000002',
              'aaaaaaaa-0000-4000-8000-000000000003');

commit;

-- ─── Results ─────────────────────────────────────────────────────────────
-- The results live in the session's temporary schema, so they disappear
-- with the session and nothing is left behind in the database. The residue
-- check is folded into the same result set, so one run reports everything.
drop function public.regression_record(text, boolean, text);

select
  'RESULT' as section,
  case when passed then 'PASS' else 'FAIL' end as result,
  label,
  coalesce(detail, '') as detail
from pg_temp.regress_results

union all

select
  'RESIDUE',
  'INFO',
  'nothing left behind',
  json_build_object(
    'auth_users', (select count(*) from auth.users where id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'profiles', (select count(*) from public.profiles where id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'datasets', (select count(*) from public.datasets where id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012')),
    'reports', (select count(*) from public.reports where id = 'aaaaaaaa-0000-4000-8000-000000000011'),
    'organisations', (select count(*) from public.organisations where id = 'aaaaaaaa-0000-4000-8000-000000000013'),
    'reputation_ledger', (select count(*) from public.reputation_ledger where profile_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'audit_logs', (select count(*) from public.audit_logs where actor_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'notifications', (select count(*) from public.notifications where profile_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%')
  )::text

order by section, result, label;
