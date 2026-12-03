-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Reputation ledger
--
-- The Phase 1 audit found that the reputation system was entirely dead:
-- `award_points()` was never called by the application, and when it was, the
-- `profiles` privilege trigger silently cancelled the write. Every member
-- therefore showed 0 points while the platform displayed a points column on
-- the directory, profiles, header and dashboard.
--
-- Worse, `award_points()` was `SECURITY DEFINER` and executable by `anon`
-- with no authorisation check. Repairing the trigger without repairing the
-- function would have turned it into a live "grant yourself 10,000 points"
-- exploit.
--
-- This migration replaces both halves with a ledger:
--
--   * `reputation_rules` holds the published point values, so the rules are
--     visible to members rather than hidden in code.
--   * `reputation_ledger` is an append-only record of every award, with a
--     unique constraint per (member, rule, source) so the same contribution
--     can never be paid for twice.
--   * `award_reputation()` is the only way to move points. It is restricted
--     to the service role and to the platform's own SECURITY DEFINER
--     functions, and it refuses to award the same source event twice.
--   * `profiles.points` becomes a running balance of the ledger, maintained
--     by the same trusted-write path.
--
-- Existing members keep their current balance: the ledger starts empty and
-- `profiles.points` is left untouched, so no reputation is lost or invented.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Published rules ─────────────────────────────────────────────────────
create table if not exists public.reputation_rules (
  key text primary key,
  label text not null,
  description text not null,
  points integer not null check (points >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.reputation_rules is
  'The published SYNTRIX reputation rules. Members can see exactly how points are earned.';

-- ─── Append-only ledger ──────────────────────────────────────────────────
create table if not exists public.reputation_ledger (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  rule_key text not null references public.reputation_rules (key),
  points integer not null,
  reason text not null,
  source_type text,
  source_id text,
  awarded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.reputation_ledger is
  'Every reputation award. Append-only; entries are never edited or deleted by members.';

create index if not exists reputation_ledger_profile_idx
  on public.reputation_ledger (profile_id, created_at desc);

-- One award per contribution. `coalesce` keeps the unique rule meaningful
-- even when an award has no source (NULLs never collide in a unique index).
create unique index if not exists reputation_ledger_once_per_source
  on public.reputation_ledger (
    profile_id,
    rule_key,
    coalesce(source_type, ''),
    coalesce(source_id, '')
  );

-- ─── Rules ───────────────────────────────────────────────────────────────
insert into public.reputation_rules (key, label, description, points, sort_order)
values
  ('dataset_approved',
   'Dataset approved',
   'A moderator approves a dataset you submitted to the repository.',
   50, 10),
  ('dataset_version_published',
   'Dataset updated',
   'You publish a new version of a dataset the community already uses.',
   15, 20),
  ('course_passed',
   'Course passed',
   'You pass a course''s final graded assessment.',
   40, 30),
  ('competition_submission',
   'Competition entry',
   'You submit a valid, scored entry to a competition.',
   20, 40),
  ('competition_top_10',
   'Competition top ten',
   'You finish in the top ten on a competition leaderboard.',
   60, 50),
  ('competition_winner',
   'Competition winner',
   'You finish first on a competition leaderboard.',
   150, 60),
  ('profile_completed',
   'Profile completed',
   'You complete the public fields of your SYNTRIX profile.',
   20, 70)
on conflict (key) do update
  set label = excluded.label,
      description = excluded.description,
      points = excluded.points,
      sort_order = excluded.sort_order;

-- ─── Awarding points ─────────────────────────────────────────────────────
-- Only the platform may call this. It is granted to the service role (for
-- server-side routes) and remains callable by the platform's own SECURITY
-- DEFINER functions, such as `submit_course_quiz`.
create or replace function public.award_reputation(
  target uuid,
  rule_key text,
  source_type text default null,
  source_id text default null,
  reason text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_points integer;
  v_reason text;
  v_new_balance integer;
begin
  if target is null then
    raise exception 'A reputation award needs a member.' using errcode = '22023';
  end if;

  select r.points, r.label
    into v_points, v_reason
    from public.reputation_rules r
   where r.key = rule_key and r.active;

  if v_points is null then
    raise exception 'Unknown or inactive reputation rule "%".', coalesce(rule_key, '')
      using errcode = '22023';
  end if;

  if coalesce(reason, '') = '' then
    v_reason := v_reason;
  end if;

  insert into public.reputation_ledger (
    profile_id, rule_key, points, reason, source_type, source_id, awarded_by
  )
  values (
    target, rule_key, v_points, coalesce(reason, v_reason),
    source_type, source_id, auth.uid()
  )
  on conflict do nothing;

  if not found then
    -- The contribution has already been paid for. Nothing to do.
    return 0;
  end if;

  update public.profiles
     set points = greatest(0, points + v_points)
   where id = target
  returning points into v_new_balance;

  return v_new_balance;
end;
$$;

revoke execute on function public.award_reputation(uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.award_reputation(uuid, text, text, text, text)
  to service_role;

-- The old entry point is retired. It is kept only so that an old deployment
-- still fails closed rather than silently granting unrestricted points.
revoke execute on function public.award_points(uuid, integer) from public, anon, authenticated;

-- ─── Reading reputation ──────────────────────────────────────────────────
-- A member reads their own ledger. The balance itself lives on
-- `profiles.points` and is read alongside the profile, so this returns the
-- award history only.
create or replace function public.my_reputation()
returns table(
  rule_key text,
  rule_label text,
  rule_description text,
  rule_points integer,
  reason text,
  source_type text,
  source_id text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    l.rule_key,
    r.label,
    r.description,
    r.points,
    l.reason,
    l.source_type,
    l.source_id,
    l.created_at
  from public.reputation_ledger l
  join public.reputation_rules r on r.key = l.rule_key
  where l.profile_id = auth.uid()
  order by l.created_at desc
  limit 100;
$$;

revoke execute on function public.my_reputation() from public, anon;
grant execute on function public.my_reputation() to authenticated;

-- ─── Rules are readable by everyone ──────────────────────────────────────
create policy "reputation_rules_public_read" on public.reputation_rules
  for select using (active or public.is_admin());

grant select on public.reputation_rules to anon, authenticated;

alter table public.reputation_rules enable row level security;
alter table public.reputation_ledger enable row level security;

-- Members read their own ledger; only the platform writes to it.
create policy "reputation_ledger_own_read" on public.reputation_ledger
  for select using (profile_id = auth.uid() or public.is_admin());

create policy "reputation_ledger_platform_write" on public.reputation_ledger
  for insert with check (public.is_platform_write());

-- ─── Award points for a passing course ───────────────────────────────────
-- The assessment is the one place where a member can earn reputation
-- without an administrator's involvement, so it is awarded here, from the
-- database, at the moment the certificate is issued.
create or replace function public.submit_course_quiz(target_quiz uuid, submitted jsonb)
returns table(
  attempt_id uuid,
  score numeric,
  total_points numeric,
  percentage numeric,
  passed boolean,
  pass_pct integer,
  attempts_used integer,
  attempts_remaining integer,
  certificate_code text,
  results jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile uuid := auth.uid();
  v_quiz public.quizzes%rowtype;
  v_course_title text;
  v_lesson_total integer;
  v_lesson_done integer;
  v_attempts integer;
  v_max_attempts integer;
  v_score numeric := 0;
  v_total numeric := 0;
  v_pct numeric := 0;
  v_passed boolean := false;
  v_results jsonb := '[]'::jsonb;
  v_attempt_id uuid;
  v_cert_code text;
begin
  if v_profile is null then
    raise exception 'You must be signed in to sit an assessment.'
      using errcode = '42501';
  end if;

  select * into v_quiz from public.quizzes q where q.id = target_quiz;
  if not found or not v_quiz.is_published then
    raise exception 'That assessment does not exist.'
      using errcode = 'P0002';
  end if;

  select c.title into v_course_title from public.courses c where c.id = v_quiz.course_id;

  select count(*) into v_lesson_total
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id;

  select count(*) into v_lesson_done
  from public.lesson_progress lp
  join public.lessons l on l.id = lp.lesson_id
  join public.modules m on m.id = l.module_id
  where m.course_id = v_quiz.course_id and lp.profile_id = v_profile;

  if v_lesson_total = 0 or v_lesson_done < v_lesson_total then
    raise exception 'Complete all % lessons before sitting the final assessment.',
      v_lesson_total using errcode = 'P0001';
  end if;

  select count(*) into v_attempts
  from public.quiz_attempts qa
  where qa.quiz_id = target_quiz and qa.profile_id = v_profile;

  v_max_attempts := v_quiz.max_attempts;
  if v_attempts >= v_max_attempts then
    raise exception 'You have used all % attempts for this assessment.', v_max_attempts
      using errcode = 'P0001';
  end if;

  select
    coalesce(sum(case when s.answer_index = qq.correct_index then qq.points else 0 end), 0),
    coalesce(sum(qq.points), 0)
  into v_score, v_total
  from public.quiz_questions qq
  left join lateral (
    select case
      when e->>'answer_index' ~ '^[0-9]+$'
        then (e->>'answer_index')::int
      else null
    end as answer_index
    from jsonb_array_elements(coalesce(submitted, '[]'::jsonb)) e
    where (e->>'question_id') = qq.id::text
    limit 1
  ) s on true
  where qq.quiz_id = target_quiz;

  v_pct := case when v_total > 0 then round((v_score / v_total) * 100, 2) else 0 end;
  v_passed := v_pct >= v_quiz.pass_pct;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', qq.id,
        'prompt', qq.prompt,
        'correct_index', qq.correct_index,
        'correct_option', qq.options -> qq.correct_index,
        'your_index', s.answer_index,
        'your_option', case
          when s.answer_index is null then null
          else qq.options -> s.answer_index
        end,
        'correct', coalesce(s.answer_index = qq.correct_index, false),
        'points', qq.points,
        'points_awarded', case
          when s.answer_index = qq.correct_index then qq.points
          else 0
        end,
        'explanation', qq.explanation
      )
      order by qq.position asc
    ),
    '[]'::jsonb
  )
  into v_results
  from public.quiz_questions qq
  left join lateral (
    select case
      when e->>'answer_index' ~ '^[0-9]+$'
        then (e->>'answer_index')::int
      else null
    end as answer_index
    from jsonb_array_elements(coalesce(submitted, '[]'::jsonb)) e
    where (e->>'question_id') = qq.id::text
    limit 1
  ) s on true
  where qq.quiz_id = target_quiz;

  insert into public.quiz_attempts (
    quiz_id, course_id, profile_id, score, total_points, percentage, passed, answers
  )
  values (
    target_quiz, v_quiz.course_id, v_profile, v_score, v_total, v_pct, v_passed,
    coalesce(submitted, '[]'::jsonb)
  )
  returning id into v_attempt_id;

  if v_passed then
    select c.code into v_cert_code
    from public.certificates c
    where c.profile_id = v_profile and c.course_id = v_quiz.course_id
    order by c.issued_at desc
    limit 1;

    if v_cert_code is null then
      insert into public.certificates (profile_id, course_id, title)
      values (
        v_profile,
        v_quiz.course_id,
        'SYNTRIX Certificate of Completion — ' || coalesce(v_course_title, 'Course')
      )
      returning code into v_cert_code;
    end if;

    -- Reputation for passing, paid once per course.
    perform public.award_reputation(
      v_profile,
      'course_passed',
      'course',
      v_quiz.course_id::text,
      'Passed the final assessment for ' || coalesce(v_course_title, 'a SYNTRIX course')
    );
  end if;

  return query
  select
    v_attempt_id,
    v_score,
    v_total,
    v_pct,
    v_passed,
    v_quiz.pass_pct,
    v_attempts + 1,
    greatest(v_max_attempts - (v_attempts + 1), 0),
    v_cert_code,
    v_results;
end;
$$;
