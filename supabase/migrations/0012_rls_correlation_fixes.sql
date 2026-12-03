-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Fix broken row-level security on organisation and project access
--
-- Two policies compared a column with itself instead of correlating the
-- subquery with the row being tested:
--
--   EXISTS (SELECT 1 FROM organisation_members om
--           WHERE om.organisation_id = om.id AND ...)
--
--   EXISTS (SELECT 1 FROM project_members pm
--           WHERE pm.project_id = pm.id AND ...)
--
-- Because the inner subquery never referenced the outer row, it was
-- uncorrelated: it asked "does some membership row satisfy id = organisation_id"
-- instead of "is this member of this organisation?". The result was that a
-- member of an unverified organisation could not read or edit it, and a
-- collaborator could not read or edit a non-public project they belong to.
--
-- Only policy text changes here. No table, column or row is touched.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Organisations ───────────────────────────────────────────────────────
drop policy if exists "orgs_public_read_verified" on public.organisations;
create policy "orgs_public_read_verified" on public.organisations
  for select
  using (
    verification_status = 'verified'
    or submitted_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.organisation_members om
      where om.organisation_id = organisations.id
        and om.profile_id = auth.uid()
    )
  );

drop policy if exists "orgs_update_owner_or_admin" on public.organisations;
create policy "orgs_update_owner_or_admin" on public.organisations
  for update
  using (
    submitted_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.organisation_members om
      where om.organisation_id = organisations.id
        and om.profile_id = auth.uid()
        and om.role in ('owner', 'admin')
    )
  );

-- ─── Projects ────────────────────────────────────────────────────────────
drop policy if exists "projects_read" on public.projects;
create policy "projects_read" on public.projects
  for select
  using (
    (visibility = 'public' and status = 'published')
    or owner_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.project_members pm
      where pm.project_id = projects.id
        and pm.profile_id = auth.uid()
    )
  );

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own" on public.projects
  for update
  using (
    owner_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.project_members pm
      where pm.project_id = projects.id
        and pm.profile_id = auth.uid()
        and pm.role = 'admin'
    )
  );
