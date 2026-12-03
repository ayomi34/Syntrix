-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Scope storage policies to buckets and to the member's own files
--
-- The Phase 1 audit found that the storage policies were unscoped:
--
--   * `storage_authenticated_upload` granted INSERT on *every* bucket to
--     *every* authenticated member. A signed-in member could therefore write
--     into the private `ground-truth` bucket — which holds competition answer
--     keys — and into the private `submissions` bucket.
--   * `storage_owner_update` and `storage_owner_delete` were equally
--     unscoped, so a member could edit or remove their own objects in the
--     private buckets.
--   * `ground-truth` had no read policy at all, so an organiser could not
--     read back the reference file they had uploaded.
--
-- The platform stores every member upload under `<member-id>/...`, so the
-- policies can require that the first path segment is the caller's own id.
-- The `ground-truth` bucket is written only by the server (service role) and
-- is read only by the competition organiser or an administrator.
--
-- Only policy text changes here. No bucket, object or row is touched.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Uploads ─────────────────────────────────────────────────────────────
-- Members may upload to the buckets that hold their own content, always
-- under their own id. The private `ground-truth` bucket is server-only.
drop policy if exists "storage_authenticated_upload" on storage.objects;
create policy "storage_authenticated_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('datasets', 'avatars', 'project-assets', 'org-logos', 'submissions')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ─── Updates ─────────────────────────────────────────────────────────────
drop policy if exists "storage_owner_update" on storage.objects;
create policy "storage_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('datasets', 'avatars', 'project-assets', 'org-logos', 'submissions')
    and owner = auth.uid()
  )
  with check (
    bucket_id in ('datasets', 'avatars', 'project-assets', 'org-logos', 'submissions')
    and owner = auth.uid()
  );

-- ─── Deletes ─────────────────────────────────────────────────────────────
drop policy if exists "storage_owner_delete" on storage.objects;
create policy "storage_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('datasets', 'avatars', 'project-assets', 'org-logos', 'submissions')
    and owner = auth.uid()
  );

-- ─── Reading ─────────────────────────────────────────────────────────────
-- The four public buckets stay publicly readable.
drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('datasets', 'avatars', 'project-assets', 'org-logos'));

-- Competition submissions are private: the owner, the competition organiser
-- and administrators may read them.
drop policy if exists "storage_submissions_staff_read" on storage.objects;
create policy "storage_submissions_staff_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'submissions'
    and (
      owner = auth.uid()
      or public.has_role(array['competition_organiser', 'admin', 'super_admin'])
    )
  );

-- Ground truth holds the competition answer key. Only the competition
-- organiser and administrators may read it — never a participant.
drop policy if exists "storage_ground_truth_staff_read" on storage.objects;
create policy "storage_ground_truth_staff_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'ground-truth'
    and public.has_role(array['competition_organiser', 'admin', 'super_admin'])
  );
