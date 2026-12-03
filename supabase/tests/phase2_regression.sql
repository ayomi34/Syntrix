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

-- The suite is written to be safe to run more than once: every fixture is
-- inserted with `on conflict do nothing`, and every fixture is removed
-- again in the cleanup at the end. The run therefore does not depend on a
-- single transaction, which lets it also be driven through a SQL API that
-- opens a new connection for each statement.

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
   '{"username":"regress_super","full_name":"Regression Super"}', now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'regress-other@syntrix.test',
   crypt('regress-pass1', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
   '{"username":"regress_other","full_name":"Regression Other Member"}', now(), now())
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

-- ─── Phase 1 fixtures ────────────────────────────────────────────────────
-- A private dataset: published, but not for the catalogue.
insert into public.datasets (id, title, slug, description, category, source_name, licence,
                             geographic_coverage, is_catalogue_entry, status, visibility,
                             download_count, view_count, uploaded_by)
values ('aaaaaaaa-0000-4000-8000-000000000014', 'REGRESSION Private Dataset', 'regression-private-dataset',
        'Temporary private dataset used by the regression suite.', 'economy_finance',
        'Regression suite', 'CC0', 'Nigeria', false, 'approved', 'private', 0, 0,
        'aaaaaaaa-0000-4000-8000-000000000001')
on conflict do nothing;

-- A draft waiting to be submitted.
insert into public.datasets (id, title, slug, description, category, source_name, licence,
                             geographic_coverage, is_catalogue_entry, status, visibility,
                             download_count, view_count, uploaded_by)
values ('aaaaaaaa-0000-4000-8000-000000000017', 'REGRESSION Draft Dataset', 'regression-draft-dataset',
        'Temporary draft dataset used by the regression suite.', 'economy_finance',
        'Regression suite', 'CC0', 'Nigeria', false, 'draft', 'public', 0, 0,
        'aaaaaaaa-0000-4000-8000-000000000001')
on conflict do nothing;

-- An API key for the member. The plaintext is never stored; the hash below
-- is a fixed value with no key behind it.
insert into public.api_keys (id, profile_id, name, key_prefix, key_hash, scopes)
values ('aaaaaaaa-0000-4000-8000-000000000015', 'aaaaaaaa-0000-4000-8000-000000000001',
        'Regression key', 'sk_live_aaaa',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        array['datasets:read', 'datasets:download'])
on conflict do nothing;

-- A personal collection belonging to the member.
insert into public.dataset_collections (id, profile_id, name, slug, description, visibility)
values ('aaaaaaaa-0000-4000-8000-000000000016', 'aaaaaaaa-0000-4000-8000-000000000001',
        'Regression collection', 'regression-collection',
        'Temporary collection used by the regression suite.', 'private')
on conflict do nothing;

insert into public.dataset_collection_items (collection_id, dataset_id)
values ('aaaaaaaa-0000-4000-8000-000000000016', 'aaaaaaaa-0000-4000-8000-000000000012')
on conflict do nothing;

-- The probe row the insert guard check leaves behind. It is removed here so
-- the suite can be run again after an interrupted run.
delete from public.datasets where slug = 'regression-self-approved';

-- Results are collected in a table rather than raised as notices, so the
-- suite produces the same machine-readable output under psql and under a
-- programmatic SQL runner.
--
-- The table is an ordinary table rather than a temporary one, so the suite
-- can also be run through a SQL API that opens a new connection for every
-- statement. It is dropped at the start and at the end of the run, and it
-- never holds anything but the outcome of this suite.
drop table if exists public.regress_results;

create table public.regress_results (
  seq serial primary key,
  label text not null,
  passed boolean not null,
  detail text
);

-- The blocks that run as `authenticated` need to be able to write to the
-- results table. The helper is therefore security-definer.
grant insert on public.regress_results to public;

-- A helper that records a PASS/FAIL result.
create or replace function public.regression_record(label text, passed boolean, detail text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- A check that could not be evaluated is a failed check, not a passing one.
  insert into public.regress_results (label, passed, detail)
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

-- ═══════════════════════════════════════════════════════════════════════════
-- 14–27. The Phase 1 platform: visibility, ownership, moderation guard,
--        API keys and collections
-- ═══════════════════════════════════════════════════════════════════════════
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_status text;
  v_owner uuid;
  v_blocked boolean;
  v_count integer;
  v_new_id uuid;
  v_allowed boolean;
  v_submitted text;
  v_audited boolean;
  v_visible boolean;
begin
  -- 14. A member cannot create an approved dataset. The insert guard
  --     forces the row into the moderation queue.
  --     The probe row is removed again in the cleanup, because a member
  --     cannot delete a dataset: that is a moderator's action.
  insert into public.datasets (title, slug, description, category, source_name,
                               geographic_coverage, uploaded_by, status)
  values ('REGRESSION Self Approved', 'regression-self-approved',
          'Temporary row used by the regression suite.', 'economy_finance',
          'Regression suite', 'Nigeria', 'aaaaaaaa-0000-4000-8000-000000000001', 'approved')
  returning id, status into v_new_id, v_status;
  perform public.regression_record('a member cannot insert an approved dataset',
                           v_status = 'pending', 'status=' || coalesce(v_status, 'null'));

  -- 15. A member cannot hand a dataset to another account.
  v_blocked := false;
  begin
    update public.datasets
       set uploaded_by = 'aaaaaaaa-0000-4000-8000-000000000002'
     where id = 'aaaaaaaa-0000-4000-8000-000000000012';
  exception when others then
    v_blocked := true;
  end;
  select uploaded_by into v_owner from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000012';
  perform public.regression_record('a member cannot change the owner of a dataset',
                           v_blocked and v_owner = 'aaaaaaaa-0000-4000-8000-000000000001',
                           'owner=' || coalesce(v_owner::text, 'null'));

  -- 16. A member cannot write the review fields. The write goes through,
  --     but the guarded columns keep their values.
  update public.datasets
     set reviewed_by = 'aaaaaaaa-0000-4000-8000-000000000001',
         reviewed_at = now()
   where id = 'aaaaaaaa-0000-4000-8000-000000000012';
  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and reviewed_by is null
     and reviewed_at is null;
  perform public.regression_record('a member cannot write the review fields',
                           v_count = 1, 'rows=' || v_count);

  -- 17. A private dataset is not readable through the catalogue policy.
  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000014';
  perform public.regression_record('the owner can still read their own private dataset',
                           v_count = 1, 'rows=' || v_count);

  -- 18. The API access rule hides a private dataset from everybody else.
  select public.api_dataset_access(
           'aaaaaaaa-0000-4000-8000-000000000014',
           'aaaaaaaa-0000-4000-8000-000000000002')
    into v_allowed;
  perform public.regression_record('a private dataset is not available through the API',
                           v_allowed is false, 'allowed=' || coalesce(v_allowed::text, 'null'));

  -- 19. A published, public dataset is available through the API.
  select public.api_dataset_access(
           'aaaaaaaa-0000-4000-8000-000000000012',
           'aaaaaaaa-0000-4000-8000-000000000002')
    into v_allowed;
  perform public.regression_record('a published dataset is available through the API',
                           v_allowed is true, 'allowed=' || coalesce(v_allowed::text, 'null'));

  -- 20. The owner can submit a draft for review.
  select public.submit_dataset_for_review('aaaaaaaa-0000-4000-8000-000000000017')
    into v_submitted;
  perform public.regression_record('the owner can submit a draft for review',
                           v_submitted = 'pending', 'status=' || coalesce(v_submitted, 'null'));

  -- 21. A draft cannot be submitted twice.
  v_blocked := false;
  begin
    perform public.submit_dataset_for_review('aaaaaaaa-0000-4000-8000-000000000017');
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('a dataset in the queue cannot be submitted again', v_blocked);

  -- 22. The uploader is recorded as the owner of the dataset.
  select exists (
    select 1 from public.dataset_contributors
     where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
       and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
       and role = 'owner'
  ) into v_visible;
  perform public.regression_record('the uploader is credited as the owner', v_visible);

  -- 23. A member cannot read another member's API keys.
  select count(*) into v_count from public.api_keys
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000002';
  perform public.regression_record('a member cannot read another member''s API keys',
                           v_count = 0, 'rows=' || v_count);

  -- 24. A member can read their own API keys.
  select count(*) into v_count from public.api_keys
   where profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('a member can read their own API keys',
                           v_count >= 1, 'rows=' || v_count);

  -- 25. A member can add a dataset to their own collection. The rule that
  --     keeps one member out of another member's collection is checked in
  --     the second member's context, below.
  v_blocked := false;
  begin
    insert into public.dataset_collection_items (collection_id, dataset_id)
    values ('aaaaaaaa-0000-4000-8000-000000000016',
            'aaaaaaaa-0000-4000-8000-000000000010');
  exception when others then
    v_blocked := true;
  end;
  select count(*) into v_count from public.dataset_collection_items
   where collection_id = 'aaaaaaaa-0000-4000-8000-000000000016'
     and dataset_id = 'aaaaaaaa-0000-4000-8000-000000000010';
  perform public.regression_record('a member can add a dataset to their own collection',
                           not v_blocked and v_count = 1, 'rows=' || v_count);

  -- 26. A member can revoke their own key, and the revocation is recorded.
  select public.revoke_api_key('aaaaaaaa-0000-4000-8000-000000000015')
    into v_allowed;
  select exists (
    select 1 from public.api_keys
     where id = 'aaaaaaaa-0000-4000-8000-000000000015'
       and revoked_at is not null
  ) into v_visible;
  perform public.regression_record('a member can revoke their own API key',
                           v_allowed is true and v_visible);

  -- 27. A key that has already been revoked cannot be revoked again.
  v_blocked := false;
  begin
    perform public.revoke_api_key('aaaaaaaa-0000-4000-8000-000000000015');
  exception when others then
    v_blocked := true;
  end;
  perform public.regression_record('a revoked key cannot be revoked again', v_blocked);
end;
$$;

-- Another ordinary member must not see the first member's private dataset,
-- and must not be able to add to the first member's collection. A
-- moderator can see any dataset, which is why this check uses a member
-- with no special role.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);

do $$
declare
  v_count integer;
  v_blocked boolean;
begin
  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000014';
  perform public.regression_record('another member cannot read a private dataset',
                           v_count = 0, 'rows=' || v_count);

  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000012';
  perform public.regression_record('a published dataset is readable by another member',
                           v_count = 1, 'rows=' || v_count);

  v_blocked := false;
  begin
    insert into public.dataset_collection_items (collection_id, dataset_id)
    values ('aaaaaaaa-0000-4000-8000-000000000016',
            'aaaaaaaa-0000-4000-8000-000000000017');
  exception when others then
    v_blocked := true;
  end;
  select count(*) into v_count from public.dataset_collection_items
   where collection_id = 'aaaaaaaa-0000-4000-8000-000000000016'
     and dataset_id = 'aaaaaaaa-0000-4000-8000-000000000017';
  perform public.regression_record('a member cannot add to another member''s collection',
                           v_blocked or v_count = 0, 'rows=' || v_count);
end;
$$;

-- A moderator can read a private dataset, because moderation needs it.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000014';
  perform public.regression_record('a moderator can read a private dataset',
                           v_count = 1, 'rows=' || v_count);
end;
$$;

-- An anonymous visitor must not find the private dataset at all.
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.datasets
   where id = 'aaaaaaaa-0000-4000-8000-000000000014';
  perform public.regression_record('an anonymous visitor cannot read a private dataset',
                           v_count = 0, 'rows=' || v_count);
end;
$$;

-- A moderator records the review decision, and the record shows who decided.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  v_status text;
  v_reviewer uuid;
  v_audited boolean;
begin
  perform public.record_dataset_review(
    'aaaaaaaa-0000-4000-8000-000000000017', 'approved', 'Regression approval'
  );
  select status, reviewed_by into v_status, v_reviewer
    from public.datasets where id = 'aaaaaaaa-0000-4000-8000-000000000017';
  perform public.regression_record('a moderator can approve a dataset',
                           v_status = 'approved', 'status=' || coalesce(v_status, 'null'));
  perform public.regression_record('the reviewer is recorded on the dataset',
                           v_reviewer = 'aaaaaaaa-0000-4000-8000-000000000003',
                           'reviewer=' || coalesce(v_reviewer::text, 'null'));

  -- The audit trail is read by the platform's administrators, so this is
  -- checked in an administrator's context.
  select exists (
    select 1 from public.audit_logs
     where action = 'dataset.submitted'
       and entity_id = 'aaaaaaaa-0000-4000-8000-000000000017'
       and actor_id = 'aaaaaaaa-0000-4000-8000-000000000001'
  ) into v_audited;
  perform public.regression_record('the submission is audited in the database', v_audited);
end;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- 37–42. The credits on a dataset: who may write them, and what they say
-- ═══════════════════════════════════════════════════════════════════════════
-- The person who uploaded a dataset is credited as its owner, by the
-- platform. The credit says who owns the work: it may not be demoted,
-- removed, or handed to somebody else, and the owner of a dataset may name
-- the people who worked on it.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  v_role text;
  v_blocked boolean;
  v_count integer;
begin
  -- 37. The owner credit cannot be demoted. The write goes through, and the
  --     role goes back to what the platform set.
  update public.dataset_contributors set role = 'contributor'
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  select role into v_role from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('the owner credit cannot be demoted',
                           v_role = 'owner', 'role=' || coalesce(v_role, 'null'));

  -- 38. The owner credit cannot be removed.
  v_blocked := false;
  begin
    delete from public.dataset_contributors
     where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
       and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  exception when others then
    v_blocked := true;
  end;
  select count(*) into v_count from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  perform public.regression_record('the owner credit cannot be removed',
                           v_blocked and v_count = 1, 'rows=' || v_count);

  -- 39. The owner of a dataset may credit somebody who worked on it.
  v_blocked := false;
  begin
    insert into public.dataset_contributors (dataset_id, profile_id, role)
    values ('aaaaaaaa-0000-4000-8000-000000000012',
            'aaaaaaaa-0000-4000-8000-000000000004', 'contributor');
  exception when others then
    v_blocked := true;
  end;
  select count(*) into v_count from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  perform public.regression_record('the owner of a dataset may credit a collaborator',
                           not v_blocked and v_count = 1, 'rows=' || v_count);

  -- 40. The 'owner' role is the uploader's alone.
  update public.dataset_contributors set role = 'owner'
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  select role into v_role from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  perform public.regression_record('the owner role cannot be given to somebody else',
                           v_role = 'contributor', 'role=' || coalesce(v_role, 'null'));
end;
$$;

-- A contributor on somebody else's dataset cannot change the credits.
-- The write is not refused with an error: the row is simply not the
-- contributor's to write, so the rule that governs it never lets the
-- statement reach the row. The credit is therefore left as it was.
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);

do $$
declare
  v_role text;
  v_count integer;
begin
  update public.dataset_contributors set role = 'maintainer'
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  select role into v_role from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  perform public.regression_record('a contributor cannot rewrite the credits',
                           v_role = 'contributor', 'role=' || coalesce(v_role, 'null'));

  delete from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  select count(*) into v_count from public.dataset_contributors
   where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
     and profile_id = 'aaaaaaaa-0000-4000-8000-000000000004';
  perform public.regression_record('a contributor cannot remove a credit',
                           v_count = 1, 'rows=' || v_count);
end;
$$;

-- The owner credit is the platform's, so the platform can still set it.
reset role;

select public.regression_record('the platform may set the owner credit',
  exists (
    select 1 from public.dataset_contributors
     where dataset_id = 'aaaaaaaa-0000-4000-8000-000000000012'
       and profile_id = 'aaaaaaaa-0000-4000-8000-000000000001'
       and role = 'owner'
  ));

-- ─── Cleanup ─────────────────────────────────────────────────────────────
reset role;

delete from public.notifications
 where profile_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                      'aaaaaaaa-0000-4000-8000-000000000002',
                      'aaaaaaaa-0000-4000-8000-000000000003',
                      'aaaaaaaa-0000-4000-8000-000000000004');
delete from public.audit_logs
 where actor_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                    'aaaaaaaa-0000-4000-8000-000000000002',
                    'aaaaaaaa-0000-4000-8000-000000000003',
                    'aaaaaaaa-0000-4000-8000-000000000004')
    or entity_id in ('aaaaaaaa-0000-4000-8000-000000000010',
                     'aaaaaaaa-0000-4000-8000-000000000011',
                     'aaaaaaaa-0000-4000-8000-000000000012',
                     'aaaaaaaa-0000-4000-8000-000000000013',
                     'aaaaaaaa-0000-4000-8000-000000000014',
                     'aaaaaaaa-0000-4000-8000-000000000015',
                     'aaaaaaaa-0000-4000-8000-000000000016',
                     'aaaaaaaa-0000-4000-8000-000000000017',
                     'aaaaaaaa-0000-4000-8000-000000000001');
delete from public.reputation_ledger
 where profile_id in ('aaaaaaaa-0000-4000-8000-000000000001',
                      'aaaaaaaa-0000-4000-8000-000000000002',
                      'aaaaaaaa-0000-4000-8000-000000000003',
                      'aaaaaaaa-0000-4000-8000-000000000004');
delete from public.dataset_tags       where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_bookmarks  where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_ratings    where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_reviews    where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_versions   where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012');
delete from public.dataset_collection_items where collection_id = 'aaaaaaaa-0000-4000-8000-000000000016';
delete from public.dataset_collections where id = 'aaaaaaaa-0000-4000-8000-000000000016';
delete from public.api_requests        where api_key_id = 'aaaaaaaa-0000-4000-8000-000000000015';
delete from public.api_keys           where id = 'aaaaaaaa-0000-4000-8000-000000000015';
delete from public.reports            where id = 'aaaaaaaa-0000-4000-8000-000000000011';
delete from public.organisations      where id = 'aaaaaaaa-0000-4000-8000-000000000013';
delete from public.datasets           where id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012', 'aaaaaaaa-0000-4000-8000-000000000014', 'aaaaaaaa-0000-4000-8000-000000000017');
delete from public.datasets           where slug = 'regression-self-approved';
delete from public.profiles
 where id in ('aaaaaaaa-0000-4000-8000-000000000001',
              'aaaaaaaa-0000-4000-8000-000000000002',
              'aaaaaaaa-0000-4000-8000-000000000003',
              'aaaaaaaa-0000-4000-8000-000000000004');
delete from auth.users
 where id in ('aaaaaaaa-0000-4000-8000-000000000001',
              'aaaaaaaa-0000-4000-8000-000000000002',
              'aaaaaaaa-0000-4000-8000-000000000003',
              'aaaaaaaa-0000-4000-8000-000000000004');

-- ─── Results ─────────────────────────────────────────────────────────────
-- The residue check is folded into the same result set, so one run reports
-- everything. The results table and the helper are removed afterwards.
select
  'RESULT' as section,
  case when passed then 'PASS' else 'FAIL' end as result,
  label,
  coalesce(detail, '') as detail
from public.regress_results

union all

select
  'RESIDUE',
  'INFO',
  'nothing left behind',
  json_build_object(
    'auth_users', (select count(*) from auth.users where id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'profiles', (select count(*) from public.profiles where id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'datasets', (select count(*) from public.datasets where id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012', 'aaaaaaaa-0000-4000-8000-000000000014', 'aaaaaaaa-0000-4000-8000-000000000017') or slug like 'regression%'),
    'api_keys', (select count(*) from public.api_keys where id = 'aaaaaaaa-0000-4000-8000-000000000015'),
    'collections', (select count(*) from public.dataset_collections where id = 'aaaaaaaa-0000-4000-8000-000000000016'),
    'reports', (select count(*) from public.reports where id = 'aaaaaaaa-0000-4000-8000-000000000011'),
    'organisations', (select count(*) from public.organisations where id = 'aaaaaaaa-0000-4000-8000-000000000013'),
    'reputation_ledger', (select count(*) from public.reputation_ledger where profile_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'audit_logs', (select count(*) from public.audit_logs where actor_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'notifications', (select count(*) from public.notifications where profile_id::text like 'aaaaaaaa-0000-4000-8000-0000000000%'),
    'ratings', (select count(*) from public.dataset_ratings where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012')),
    'reviews', (select count(*) from public.dataset_reviews where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012')),
    'contributors', (select count(*) from public.dataset_contributors where dataset_id in ('aaaaaaaa-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000012', 'aaaaaaaa-0000-4000-8000-000000000014', 'aaaaaaaa-0000-4000-8000-000000000017'))
  )::text

order by section, result, label;

drop function public.regression_record(text, boolean, text);
drop table public.regress_results;
