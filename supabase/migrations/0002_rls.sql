-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Row Level Security, privilege locks and storage policies
--
-- Principles:
--   * Public content (approved datasets, open competitions, published
--     projects/posts/courses) is readable without an account.
--   * Users can only write their own rows.
--   * Privileged columns (roles, verification, moderation status, scores)
--     are locked by triggers; only moderators/admins (or the service role)
--     can change them.
--   * The ground-truth storage bucket has no user policies at all: only the
--     service-role key can read it.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Privilege-lock triggers ───────────────────────────────────────────────

-- Users cannot self-assign roles, verification or points.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role := old.role;
    new.is_verified := old.is_verified;
    new.points := old.points;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_privileged before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- Only moderators/admins (or the service role) can change dataset moderation
-- state or the download/view counters.
create or replace function public.protect_dataset_moderation()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.has_role(array['admin','super_admin','dataset_moderator']) then
    new.status := old.status;
    new.moderation_note := old.moderation_note;
    new.download_count := old.download_count;
    new.view_count := old.view_count;
  end if;
  return new;
end;
$$;

create trigger datasets_protect_moderation before update on public.datasets
  for each row execute function public.protect_dataset_moderation();

-- Organisation verification is admin-only.
create or replace function public.protect_org_verification()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.verification_status := old.verification_status;
    new.verification_note := old.verification_note;
    new.verified_at := old.verified_at;
  end if;
  return new;
end;
$$;

create trigger organisations_protect_verification before update on public.organisations
  for each row execute function public.protect_org_verification();

-- Submission scores are written by the scoring engine (service role) or admins.
create or replace function public.protect_submission_scores()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.score := old.score;
    new.status := old.status;
    new.error_message := old.error_message;
    new.scored_at := old.scored_at;
  end if;
  return new;
end;
$$;

create trigger submissions_protect_scores before update on public.submissions
  for each row execute function public.protect_submission_scores();

-- ─── Enable RLS ────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.datasets enable row level security;
alter table public.competitions enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.competition_participants enable row level security;
alter table public.submissions enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_votes enable row level security;
alter table public.follows enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.reports enable row level security;
alter table public.audit_logs enable row level security;
alter table public.ai_usage enable row level security;
alter table public.payment_orders enable row level security;

-- ─── Profiles ──────────────────────────────────────────────────────────────

create policy "profiles_public_read" on public.profiles
  for select using (true);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_admin_update" on public.profiles
  for update using (public.is_admin()) with check (public.is_admin());
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- ─── Organisations ─────────────────────────────────────────────────────────

create policy "orgs_public_read_verified" on public.organisations
  for select using (
    verification_status = 'verified'
    or submitted_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.organisation_members om
      where om.organisation_id = id and om.profile_id = auth.uid()
    )
  );
create policy "orgs_insert_own" on public.organisations
  for insert with check (submitted_by = auth.uid());
create policy "orgs_update_owner_or_admin" on public.organisations
  for update using (
    submitted_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.organisation_members om
      where om.organisation_id = id and om.profile_id = auth.uid() and om.role in ('owner','admin')
    )
  );
create policy "orgs_admin_delete" on public.organisations
  for delete using (public.is_admin());

create policy "org_members_read" on public.organisation_members
  for select using (true);
create policy "org_members_join_self" on public.organisation_members
  for insert with check (profile_id = auth.uid() or public.is_admin());
create policy "org_members_leave" on public.organisation_members
  for delete using (profile_id = auth.uid() or public.is_admin());

-- ─── Datasets ──────────────────────────────────────────────────────────────

create policy "datasets_read_public_or_own" on public.datasets
  for select using (
    status = 'approved'
    or uploaded_by = auth.uid()
    or public.has_role(array['admin','super_admin','dataset_moderator'])
  );
create policy "datasets_insert_own" on public.datasets
  for insert with check (uploaded_by = auth.uid() or public.is_admin());
create policy "datasets_update_own_or_moderator" on public.datasets
  for update using (
    uploaded_by = auth.uid()
    or public.has_role(array['admin','super_admin','dataset_moderator'])
  );
create policy "datasets_admin_delete" on public.datasets
  for delete using (public.is_admin());

-- ─── Competitions ──────────────────────────────────────────────────────────

create policy "competitions_read_open_or_own" on public.competitions
  for select using (
    status in ('upcoming','open','closed','judging','completed')
    or organiser_id = auth.uid()
    or public.is_admin()
  );
create policy "competitions_insert_organisers" on public.competitions
  for insert with check (
    organiser_id = auth.uid()
    and public.has_role(array['competition_organiser','admin','super_admin'])
  );
create policy "competitions_update_own_or_admin" on public.competitions
  for update using (organiser_id = auth.uid() or public.is_admin());
create policy "competitions_delete_admin" on public.competitions
  for delete using (public.is_admin());

create policy "teams_read" on public.teams
  for select using (true);
create policy "teams_insert_leader" on public.teams
  for insert with check (leader_id = auth.uid() or public.is_admin());
create policy "teams_update_leader" on public.teams
  for update using (leader_id = auth.uid() or public.is_admin());
create policy "teams_delete_leader" on public.teams
  for delete using (leader_id = auth.uid() or public.is_admin());

create policy "team_members_read" on public.team_members
  for select using (true);
create policy "team_members_insert" on public.team_members
  for insert with check (
    profile_id = auth.uid()
    or exists (select 1 from public.teams t where t.id = team_id and t.leader_id = auth.uid())
    or public.is_admin()
  );
create policy "team_members_delete" on public.team_members
  for delete using (
    profile_id = auth.uid()
    or exists (select 1 from public.teams t where t.id = team_id and t.leader_id = auth.uid())
    or public.is_admin()
  );

create policy "participants_read" on public.competition_participants
  for select using (true);
create policy "participants_join_self" on public.competition_participants
  for insert with check (
    (profile_id = auth.uid() and team_id is null)
    or exists (select 1 from public.team_members tm where tm.team_id = competition_participants.team_id and tm.profile_id = auth.uid())
    or public.is_admin()
  );
create policy "participants_leave" on public.competition_participants
  for delete using (profile_id = auth.uid() or public.is_admin());

-- ─── Submissions ───────────────────────────────────────────────────────────

create policy "submissions_read_own_or_staff" on public.submissions
  for select using (
    profile_id = auth.uid()
    or exists (select 1 from public.team_members tm where tm.team_id = submissions.team_id and tm.profile_id = auth.uid())
    or public.is_admin()
    or public.has_role(array['competition_organiser'])
  );
create policy "submissions_insert_own" on public.submissions
  for insert with check (profile_id = auth.uid());
create policy "submissions_admin_delete" on public.submissions
  for delete using (public.is_admin());

-- ─── Projects ──────────────────────────────────────────────────────────────

create policy "projects_read" on public.projects
  for select using (
    (visibility = 'public' and status = 'published')
    or owner_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.project_members pm where pm.project_id = id and pm.profile_id = auth.uid())
  );
create policy "projects_insert_own" on public.projects
  for insert with check (owner_id = auth.uid());
create policy "projects_update_own" on public.projects
  for update using (
    owner_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.project_members pm where pm.project_id = id and pm.profile_id = auth.uid() and pm.role = 'admin')
  );
create policy "projects_delete_own" on public.projects
  for delete using (owner_id = auth.uid() or public.is_admin());

create policy "project_members_read" on public.project_members
  for select using (true);
create policy "project_members_insert" on public.project_members
  for insert with check (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
    or profile_id = auth.uid()
    or public.is_admin()
  );
create policy "project_members_delete" on public.project_members
  for delete using (
    exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
    or profile_id = auth.uid()
    or public.is_admin()
  );

-- ─── Community ─────────────────────────────────────────────────────────────

create policy "posts_read" on public.posts
  for select using (
    status = 'published'
    or author_id = auth.uid()
    or public.has_role(array['admin','super_admin','community_moderator'])
  );
create policy "posts_insert_own" on public.posts
  for insert with check (author_id = auth.uid());
create policy "posts_update_own_or_mod" on public.posts
  for update using (
    author_id = auth.uid()
    or public.has_role(array['admin','super_admin','community_moderator'])
  );
create policy "posts_delete_own_or_mod" on public.posts
  for delete using (
    author_id = auth.uid()
    or public.has_role(array['admin','super_admin','community_moderator'])
  );

create policy "comments_read" on public.comments
  for select using (status = 'published' or author_id = auth.uid() or public.is_admin());
create policy "comments_insert_own" on public.comments
  for insert with check (author_id = auth.uid());
create policy "comments_update_own" on public.comments
  for update using (author_id = auth.uid() or public.has_role(array['admin','super_admin','community_moderator']));
create policy "comments_delete_own_or_mod" on public.comments
  for delete using (author_id = auth.uid() or public.has_role(array['admin','super_admin','community_moderator']));

create policy "votes_read" on public.post_votes
  for select using (true);
create policy "votes_insert_own" on public.post_votes
  for insert with check (profile_id = auth.uid());
create policy "votes_delete_own" on public.post_votes
  for delete using (profile_id = auth.uid());

create policy "follows_read" on public.follows
  for select using (true);
create policy "follows_insert_own" on public.follows
  for insert with check (follower_id = auth.uid());
create policy "follows_delete_own" on public.follows
  for delete using (follower_id = auth.uid());

-- ─── Learning ──────────────────────────────────────────────────────────────

create policy "courses_read" on public.courses
  for select using (is_published or public.is_admin());
create policy "courses_admin_write" on public.courses
  for all using (public.is_admin()) with check (public.is_admin());

create policy "modules_read" on public.modules
  for select using (
    exists (select 1 from public.courses c where c.id = course_id and (c.is_published or public.is_admin()))
    or public.is_admin()
  );
create policy "modules_admin_write" on public.modules
  for all using (public.is_admin()) with check (public.is_admin());

create policy "lessons_read" on public.lessons
  for select using (
    exists (
      select 1 from public.modules m join public.courses c on c.id = m.course_id
      where m.id = module_id and (c.is_published or public.is_admin())
    )
    or public.is_admin()
  );
create policy "lessons_admin_write" on public.lessons
  for all using (public.is_admin()) with check (public.is_admin());

create policy "enrollments_own_read" on public.enrollments
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "enrollments_insert_own" on public.enrollments
  for insert with check (profile_id = auth.uid());
create policy "enrollments_update_own" on public.enrollments
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "enrollments_delete_own" on public.enrollments
  for delete using (profile_id = auth.uid());

create policy "lesson_progress_own" on public.lesson_progress
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "lesson_progress_insert_own" on public.lesson_progress
  for insert with check (profile_id = auth.uid());
create policy "lesson_progress_delete_own" on public.lesson_progress
  for delete using (profile_id = auth.uid());

-- ─── Certificates (publicly verifiable) ────────────────────────────────────

create policy "certificates_public_read" on public.certificates
  for select using (true);
create policy "certificates_insert_own" on public.certificates
  for insert with check (profile_id = auth.uid() or public.is_admin());
create policy "certificates_admin_delete" on public.certificates
  for delete using (public.is_admin());

-- ─── Notifications & announcements ─────────────────────────────────────────

create policy "notifications_own_read" on public.notifications
  for select using (profile_id = auth.uid());
create policy "notifications_own_update" on public.notifications
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "notifications_own_delete" on public.notifications
  for delete using (profile_id = auth.uid());

create policy "announcements_read" on public.announcements
  for select using (published_at is not null or public.is_admin());
create policy "announcements_admin_write" on public.announcements
  for all using (public.is_admin()) with check (public.is_admin());

-- ─── Moderation, audit, AI usage, payments ─────────────────────────────────

create policy "reports_read" on public.reports
  for select using (reporter_id = auth.uid() or public.has_role(array['admin','super_admin','community_moderator','dataset_moderator']));
create policy "reports_insert_own" on public.reports
  for insert with check (reporter_id = auth.uid());
create policy "reports_staff_update" on public.reports
  for update using (public.has_role(array['admin','super_admin','community_moderator','dataset_moderator']));

create policy "audit_admin_read" on public.audit_logs
  for select using (public.is_admin());
create policy "audit_insert" on public.audit_logs
  for insert with check (actor_id = auth.uid() or public.is_admin());

create policy "ai_usage_own_read" on public.ai_usage
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "ai_usage_insert_own" on public.ai_usage
  for insert with check (profile_id = auth.uid());

create policy "payments_own_read" on public.payment_orders
  for select using (profile_id = auth.uid() or public.is_admin());
create policy "payments_insert_own" on public.payment_orders
  for insert with check (profile_id = auth.uid() and status = 'pending');
create policy "payments_admin_update" on public.payment_orders
  for update using (public.is_admin()) with check (public.is_admin());

-- ─── Storage buckets ───────────────────────────────────────────────────────
-- Public buckets: approved public assets. Private buckets: submissions and
-- ground truth (ground truth has NO user policies — service role only).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('datasets', 'datasets', true, 52428800,
    array['text/csv','text/plain','application/json','application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/zip','application/octet-stream','application/geo+json']),
  ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/webp']),
  ('project-assets', 'project-assets', true, 10485760,
    array['image/png','image/jpeg','image/webp','application/pdf','text/plain']),
  ('org-logos', 'org-logos', true, 2097152, array['image/png','image/jpeg','image/webp']),
  ('submissions', 'submissions', false, 10485760, array['text/csv','text/plain']),
  ('ground-truth', 'ground-truth', false, 10485760, array['text/csv','text/plain'])
on conflict (id) do nothing;

create policy "storage_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('datasets','avatars','project-assets','org-logos'));

create policy "storage_authenticated_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('datasets','avatars','project-assets','org-logos','submissions')
    and owner = auth.uid()
  );

create policy "storage_owner_update" on storage.objects
  for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

create policy "storage_owner_delete" on storage.objects
  for delete to authenticated
  using (owner = auth.uid() or public.is_admin());

create policy "storage_submissions_staff_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submissions'
    and (owner = auth.uid() or public.has_role(array['competition_organiser','admin','super_admin']))
  );
