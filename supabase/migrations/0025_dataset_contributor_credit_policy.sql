-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX 2.0 — Phase 1 (continued): a dataset's owner may name its authors
--
-- `dataset_contributors` is the list of people who worked on a dataset. The
-- person who uploaded it names them.
--
-- The row-level security on the table required two things at once:
--
--     (profile_id = auth.uid()) AND (the editor owns the dataset, or is a
--                                    moderator)
--
-- Read as a whole that says "you may write a credit on your own dataset,
-- but only about yourself". Which is the opposite of what the feature is
-- for: the editor is naming somebody else. Every attempt to credit a
-- collaborator failed with "new row violates row-level security policy",
-- and the interface offered a member list it could not use.
--
-- The second half of the condition is the rule that matters, and it is the
-- one that was already there: only the person who uploaded the dataset, and
-- the moderators, may write its credits. The first half is dropped, so that
-- the editor may name anybody.
--
-- The reverse direction is tightened: a contributor who is credited on
-- somebody else's dataset could previously rewrite their own row, and so
-- promote themselves. They no longer can. Credits on a dataset are written
-- by that dataset's owner and by the moderators, and by nobody else.
--
-- The owner credit itself is protected by the guard in 0024, so this does
-- not open a way to take over a dataset.
-- ═══════════════════════════════════════════════════════════════════════════

drop policy if exists dataset_contributors_write on public.dataset_contributors;

create policy dataset_contributors_write on public.dataset_contributors
  for insert
  with check (
    exists (
      select 1
        from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin', 'super_admin', 'dataset_moderator']))
    )
  );

drop policy if exists dataset_contributors_update on public.dataset_contributors;

create policy dataset_contributors_update on public.dataset_contributors
  for update
  using (
    exists (
      select 1
        from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin', 'super_admin', 'dataset_moderator']))
    )
  )
  with check (
    exists (
      select 1
        from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin', 'super_admin', 'dataset_moderator']))
    )
  );

drop policy if exists dataset_contributors_delete on public.dataset_contributors;

create policy dataset_contributors_delete on public.dataset_contributors
  for delete
  using (
    exists (
      select 1
        from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin', 'super_admin', 'dataset_moderator']))
    )
  );
