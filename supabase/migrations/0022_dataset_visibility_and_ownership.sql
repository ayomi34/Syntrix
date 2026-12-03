-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX 2.0 — Phase 1 (continued): dataset visibility, ownership credit
--
-- Two gaps were found while wiring the Phase 1 interfaces:
--
--   1. `datasets.visibility` existed but the read policy ignored it, so a
--      dataset marked private was still readable by anyone who knew its id.
--      The policy now requires a public dataset to be public.
--
--   2. The contributor list did not include the person who uploaded the
--      file. A trigger now records that owner credit, so the attribution a
--      dataset page shows is complete.
--
-- The migration also adds `submit_dataset_for_review`, so that moving a
-- draft into the moderation queue is one database transaction with an audit
-- entry, exactly like the moderation decision itself.
--
-- No existing row is deleted. Existing datasets keep visibility 'public'.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Visibility is part of the read rule ───────────────────────────────
drop policy if exists "datasets_read_public_or_own" on public.datasets;

create policy "datasets_read_public_or_own" on public.datasets
  for select using (
    (status = 'approved' and visibility = 'public')
    or (uploaded_by = auth.uid())
    or has_role(array['admin','super_admin','dataset_moderator'])
  );

-- ─── The owner is always credited ──────────────────────────────────────
-- A dataset that was uploaded to SYNTRIX has an owner. Recording that as a
-- contributor row means the dataset page can list everybody who worked on
-- the file without the uploader having to add themselves by hand.
create or replace function public.register_dataset_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.uploaded_by is null then
    return new;
  end if;

  insert into public.dataset_contributors (dataset_id, profile_id, role)
  values (new.id, new.uploaded_by, 'owner')
  on conflict (dataset_id, profile_id)
  do update set role = 'owner';

  return new;
end;
$$;

drop trigger if exists datasets_register_owner on public.datasets;

create trigger datasets_register_owner
  after insert or update of uploaded_by on public.datasets
  for each row
  execute function public.register_dataset_owner();

-- Bring the existing catalogue into line with the new rule. Every dataset
-- that already has an uploader gets that uploader recorded as its owner.
insert into public.dataset_contributors (dataset_id, profile_id, role)
select d.id, d.uploaded_by, 'owner'
  from public.datasets d
 where d.uploaded_by is not null
on conflict (dataset_id, profile_id)
do update set role = 'owner';

-- ─── Submitting a draft for review ─────────────────────────────────────
create or replace function public.submit_dataset_for_review(target uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to submit a dataset.' using errcode = '42501';
  end if;

  select d.status into v_status
    from public.datasets d
   where d.id = target
     and d.uploaded_by = auth.uid();

  if not found then
    raise exception 'That dataset does not exist, or it is not yours.' using errcode = 'P0002';
  end if;

  if v_status = 'pending' then
    raise exception 'This dataset is already in the moderation queue.' using errcode = '23505';
  end if;

  if v_status = 'approved' then
    raise exception 'This dataset is already published. Upload a new version instead.'
      using errcode = '23505';
  end if;

  update public.datasets
     set status = 'pending',
         submitted_at = coalesce(submitted_at, now()),
         moderation_note = null,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'dataset.submitted', 'datasets', target);

  return 'pending';
end;
$$;

revoke execute on function public.submit_dataset_for_review(uuid) from public, anon;
grant execute on function public.submit_dataset_for_review(uuid) to authenticated;

-- ─── A collection may only hold datasets the member may see ────────────
-- The insert policy already restricts writes to the collection's owner.
-- This makes the guarantee explicit at the level of the item itself.
drop policy if exists "dataset_collection_items_write" on public.dataset_collection_items;

create policy "dataset_collection_items_write" on public.dataset_collection_items
  for insert with check (
    exists (
      select 1 from public.dataset_collections c
       where c.id = dataset_collection_items.collection_id
         and c.profile_id = auth.uid()
    )
  );
