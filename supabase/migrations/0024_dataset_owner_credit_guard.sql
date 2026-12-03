-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX 2.0 — Phase 1 (continued): the owner's credit is the platform's
--
-- When a dataset is uploaded, the platform records who uploaded it:
--
--     insert into public.dataset_contributors (dataset_id, profile_id, role)
--     values (new.id, new.uploaded_by, 'owner')
--
-- That row says who owns the work. The row-level security on
-- `dataset_contributors` lets the person who uploaded a dataset — and the
-- moderators — add, change and remove the credits on it. Which is right for
-- a contributor's name. But it also meant that the owner credit itself was
-- editable: a member could demote their own 'owner' row to 'contributor',
-- or delete it, and the dataset would then say that nobody had uploaded it.
--
-- The interface already refused to remove the owner credit. The database did
-- not, and the database is what the API and PostgREST both go through, so
-- the rule belongs here.
--
-- The guard works the same way as the moderation guard in 0023: it decides
-- who is writing by the role that issued the statement. A write issued by the
-- platform — the upload trigger, a moderator function running with
-- elevated rights, the cascade that removes the credits when a dataset is
-- deleted — is left alone. A member's own write is repaired where it can be
-- repaired, and refused where it cannot.
--
-- No existing row is changed.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── The guard ─────────────────────────────────────────────────────────
-- Deliberately NOT security definer: it has to see the role that issued the
-- statement, and a SECURITY DEFINER function would report its own owner.
create or replace function public.guard_dataset_contributor_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_owner uuid;
  v_dataset_id uuid;
begin
  -- Which record this statement touches depends on the operation, and a
  -- trigger that returns the wrong one does something worse than nothing:
  -- a BEFORE DELETE trigger that returns NEW — which is null in a delete —
  -- cancels the deletion outright. That is how a credit gets orphaned when
  -- its dataset is deleted and the cascade comes to remove it.
  if tg_op = 'DELETE' then
    v_dataset_id := old.dataset_id;
  else
    v_dataset_id := new.dataset_id;
  end if;

  -- A write issued by the platform is the platform's own business.
  if public.is_platform_write() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  select d.uploaded_by into v_owner
    from public.datasets d
   where d.id = v_dataset_id;

  -- No dataset, or no uploader: nothing to guard.
  if v_owner is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- Removing the owner credit cannot be repaired, because the row is gone.
  if tg_op = 'DELETE' then
    if old.profile_id = v_owner then
      raise exception 'The owner credit of a dataset cannot be removed.'
        using errcode = '42501';
    end if;
    return old;
  end if;

  -- The uploader's credit may not be demoted: the role goes back to 'owner'.
  if new.profile_id = v_owner then
    if new.role is distinct from 'owner' then
      new.role := 'owner';
    end if;
    return new;
  end if;

  -- Nor may the owner credit be handed to somebody else. That would move
  -- the row off the uploader, which cannot be repaired here.
  if tg_op = 'UPDATE' and old.profile_id = v_owner then
    raise exception 'The owner credit of a dataset cannot be given to somebody else.'
      using errcode = '42501';
  end if;

  -- And 'owner' is only ever the uploader's role to hold.
  if new.role = 'owner' then
    new.role := 'contributor';
  end if;

  return new;
end;
$$;

drop trigger if exists dataset_contributors_guard_ownership on public.dataset_contributors;

create trigger dataset_contributors_guard_ownership
  before insert or update or delete on public.dataset_contributors
  for each row
  execute function public.guard_dataset_contributor_ownership();

-- ─── The owner's credit is restored where it was lost ─────────────────
-- A member who demoted or deleted their own owner credit before this
-- guard existed gets it back, so the dataset names its uploader again.
insert into public.dataset_contributors (dataset_id, profile_id, role)
select d.id, d.uploaded_by, 'owner'
  from public.datasets d
 where d.uploaded_by is not null
   and not exists (
     select 1
       from public.dataset_contributors c
      where c.dataset_id = d.id
        and c.profile_id = d.uploaded_by
        and c.role = 'owner'
   )
on conflict (dataset_id, profile_id)
do update set role = 'owner';

-- ─── Credits left behind by a dataset that no longer exists ───────────
-- The guard that came before this one returned the wrong record on delete,
-- which cancelled the cascade that removes a dataset's credits. Whatever
-- was left behind is cleaned up here.
delete from public.dataset_contributors c
 where not exists (
   select 1 from public.datasets d where d.id = c.dataset_id
 );
