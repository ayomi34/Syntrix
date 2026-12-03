-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Trusted platform writes, role guard and assessment hardening
--
-- Why this migration exists
-- ------------------------
-- SYNTRIX protects privileged columns with BEFORE UPDATE triggers. Those
-- triggers decide whether the writer is allowed to change a column by asking
-- "is the current caller a moderator?". That question is answered with
-- `auth.uid()`, which reports the *signed-in member* — even when the write
-- was performed by a SECURITY DEFINER function running as the platform.
--
-- The result was that the platform could never maintain its own statistics:
--
--   * `record_dataset_download()` incremented `download_count`, but the
--     moderation trigger immediately reset it — for every signed-in member.
--     Anonymous visitors were unaffected, so the counters read 0 downloads
--     across the whole repository.
--   * `award_points()` was silently cancelled by the equivalent guard on
--     `profiles`, and was never called by the application anyway.
--
-- The fix distinguishes *who is writing* from *who is signed in*:
--
--   current_user = 'authenticated'  -> a member wrote this row directly
--   current_user = 'postgres'        -> a SECURITY DEFINER function wrote it
--   current_user = 'service_role'    -> the server wrote it with the
--                                       service-role key
--
-- `current_user` cannot be spoofed by a client: PostgREST sets the database
-- role from the API key, and a SECURITY DEFINER function always executes as
-- its owner. It is the only trustworthy signal available inside a trigger.
--
-- This migration also closes three further issues found in the Phase 1 audit:
--   * an `admin` could promote themselves to `super_admin` (D5);
--   * `award_points` was executable by `anon` with no authorisation (S2);
--   * `quiz_questions_for_course` could serve a question paper to an
--     anonymous visitor for a course that had no lessons (D7).
--
-- Only functions, triggers and policies are changed. No table, column or row
-- is added, dropped or rewritten.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Who is writing? ─────────────────────────────────────────────────────
-- True when the statement is executed by the platform itself (a SECURITY
-- DEFINER function owned by the migration owner, or a server-side request
-- carrying the service-role key) rather than by a member's own session.
create or replace function public.is_platform_write()
returns boolean
language sql
stable
set search_path = public
as $$
  select current_user in ('postgres', 'service_role', 'supabase_admin');
$$;

grant execute on function public.is_platform_write() to anon, authenticated;

-- ─── Dataset moderation and counters ─────────────────────────────────────
-- Members may edit their own dataset metadata but may not approve it, and
-- may not touch the counters. The platform may do both.
create or replace function public.protect_dataset_moderation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() then
    return new;
  end if;

  if auth.uid() is not null
     and not public.has_role(array['admin', 'super_admin', 'dataset_moderator']) then
    new.status := old.status;
    new.moderation_note := old.moderation_note;
    new.download_count := old.download_count;
    new.view_count := old.view_count;
  end if;
  return new;
end;
$$;

-- The counters are now maintained by the platform. They are still callable
-- over PostgREST so the server can record a real download, but the direct
-- `datasets.update()` path stays blocked by the trigger above.
create or replace function public.record_dataset_download(dataset_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.datasets
     set download_count = download_count + 1
   where id = dataset_id;
end;
$$;

create or replace function public.record_dataset_view(dataset_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.datasets
     set view_count = view_count + 1
   where id = dataset_id;
end;
$$;

-- ─── Profile privilege columns and role escalation ──────────────────────
-- `role`, `points` and `is_verified` are privileged. A member may never
-- change them. An administrator may verify a member, but only a Super
-- Administrator may grant or revoke the Super Administrator role.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() then
    return new;
  end if;

  if auth.uid() is not null then
    if not public.is_admin() then
      new.role := old.role;
      new.is_verified := old.is_verified;
      new.points := old.points;
    else
      if new.role is distinct from old.role
         and (new.role = 'super_admin' or old.role = 'super_admin')
         and not public.has_role(array['super_admin']) then
        new.role := old.role;
      end if;
      -- Points are earned, never set: only the reputation ledger may move
      -- them, and it runs as the platform.
      new.points := old.points;
    end if;
  end if;
  return new;
end;
$$;

-- ─── Organisation verification and submission scores ─────────────────────
create or replace function public.protect_org_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() then
    return new;
  end if;

  if auth.uid() is not null and not public.is_admin() then
    new.verification_status := old.verification_status;
    new.verification_note := old.verification_note;
    new.verified_at := old.verified_at;
  end if;
  return new;
end;
$$;

create or replace function public.protect_submission_scores()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_platform_write() then
    return new;
  end if;

  if auth.uid() is not null and not public.is_admin() then
    new.score := old.score;
    new.status := old.status;
    new.error_message := old.error_message;
    new.scored_at := old.scored_at;
  end if;
  return new;
end;
$$;

-- ─── Role changes go through one audited entry point ────────────────────
-- `set_user_role` is the only supported way to change a member's role. It
-- writes the audit log itself, from the database, so the record cannot be
-- forged from the browser.
create or replace function public.set_user_role(target uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
  v_target_role text;
  v_allowed text[] := array[
    'user', 'competition_organiser', 'dataset_moderator',
    'community_moderator', 'admin', 'super_admin'
  ];
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to change roles.' using errcode = '42501';
  end if;

  select role into v_actor_role from public.profiles where id = auth.uid();
  if v_actor_role is null or v_actor_role not in ('admin', 'super_admin') then
    raise exception 'Only administrators can change roles.' using errcode = '42501';
  end if;

  if new_role is null or not (new_role = any(v_allowed)) then
    raise exception 'Unknown role "%".', coalesce(new_role, '') using errcode = '22023';
  end if;

  if target is null or target = auth.uid() then
    raise exception 'You cannot change your own role.' using errcode = '42501';
  end if;

  select role into v_target_role from public.profiles where id = target;
  if v_target_role is null then
    raise exception 'That member does not exist.' using errcode = 'P0002';
  end if;

  if v_actor_role <> 'super_admin'
     and (new_role = 'super_admin' or v_target_role = 'super_admin') then
    raise exception 'Only a Super Administrator can grant or revoke the Super Administrator role.'
      using errcode = '42501';
  end if;

  update public.profiles set role = new_role where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'admin.role_change',
    'profile',
    target::text,
    jsonb_build_object('from', v_target_role, 'to', new_role)
  );
end;
$$;

revoke execute on function public.set_user_role(uuid, text) from public, anon;
grant execute on function public.set_user_role(uuid, text) to authenticated;

-- ─── Reputation points are not a public function ─────────────────────────
-- `award_points` writes a privileged column. It is replaced in a later
-- migration by the ledger-backed version, but from this point on it may only
-- be called by the server (service role) or by a SECURITY DEFINER function
-- owned by the platform.
revoke execute on function public.award_points(uuid, integer) from public, anon, authenticated;
grant execute on function public.award_points(uuid, integer) to service_role;

-- ─── Assessment papers need a signed-in candidate ───────────────────────
-- The completion test compared the course's lesson count with the caller's
-- progress count. For an anonymous caller the progress count is zero, so a
-- course with no lessons would satisfy `0 = 0` and serve the paper to the
-- public. Require an authenticated candidate, and require the course to
-- actually have lessons.
create or replace function public.quiz_questions_for_course(target_course uuid)
returns table(
  quiz_id uuid,
  question_id uuid,
  prompt text,
  options jsonb,
  points integer,
  question_position integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    q.id,
    qq.id,
    qq.prompt,
    qq.options,
    qq.points,
    qq.position
  from public.quizzes q
  join public.quiz_questions qq on qq.quiz_id = q.id
  where q.course_id = target_course
    and q.is_published
    and auth.uid() is not null
    and exists (
      select 1 from public.courses c
      where c.id = q.course_id and (c.is_published or public.is_admin())
    )
    and (
      public.is_admin()
      or (
        (select count(*)
           from public.lessons l
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id) > 0
        and
        (select count(*)
           from public.lessons l
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id)
        =
        (select count(*)
           from public.lesson_progress lp
           join public.lessons l on l.id = lp.lesson_id
           join public.modules m on m.id = l.module_id
          where m.course_id = q.course_id and lp.profile_id = auth.uid())
      )
    )
  order by qq.position asc, qq.id asc;
$$;
