-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX 2.0 — Phase 1 (continued): moderation fields are not self-service
--
-- The row-level security on `datasets` lets the person who uploaded a
-- dataset update that row. That is right for metadata, but the same policy
-- also let an uploader set their own `status` to 'approved', write the
-- review fields, and inflate the download and view counters.
--
-- Two triggers close that gap. They decide who is writing by the database
-- role that issued the statement:
--
--   * `current_user` is 'authenticated' or 'anon' for a member's own write
--   * `current_user` is the definer's role for a statement issued from
--     inside a SECURITY DEFINER function (moderation decisions, the
--     download counter, the submission RPC)
--
-- So a member can create a draft or a submission, edit their own metadata
-- and take their dataset back from 'rejected' to 'pending' — but only a
-- moderator can approve, and only SYNTRIX itself can move the counters.
--
-- No existing row is changed.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Who is writing ────────────────────────────────────────────────────
-- `is_platform_write` already answers this question for the rest of the
-- schema: it is true when the statement came from the server (a SECURITY
-- DEFINER function owned by postgres, or the service role) and false when
-- it came from a member's own session.
create or replace function public.is_privileged_dataset_write()
returns boolean
language sql
stable
as $$
  select public.is_platform_write();
$$;

-- ─── On insert ─────────────────────────────────────────────────────────
-- These trigger functions are deliberately NOT security definer: they have
-- to see the role that issued the statement, and a SECURITY DEFINER
-- function would report its own owner instead.
create or replace function public.guard_dataset_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_privileged_dataset_write() then
    return new;
  end if;

  -- A member may create a draft or a submission, never an approved dataset.
  if new.status is null or new.status not in ('draft', 'pending', 'rejected') then
    new.status := 'pending';
  end if;

  new.reviewed_by := null;
  new.reviewed_at := null;
  new.download_count := 0;
  new.view_count := 0;
  new.version := 1;
  new.published_at := null;

  return new;
end;
$$;

drop trigger if exists datasets_guard_insert on public.datasets;

create trigger datasets_guard_insert
  before insert on public.datasets
  for each row
  execute function public.guard_dataset_insert();

-- ─── On update ─────────────────────────────────────────────────────────
-- The protected fields are neutralised rather than rejected: the member's
-- update goes through and simply does not carry the forbidden value, which
-- is the same treatment the rest of the platform gives to a guarded write.
-- Changing the owner is the one exception — it is refused outright,
-- because handing a dataset to another account is never a mistake worth
-- silently undoing.
create or replace function public.guard_dataset_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_privileged_dataset_write() then
    return new;
  end if;

  -- A dataset cannot be handed over to another account.
  if new.uploaded_by is distinct from old.uploaded_by then
    raise exception 'The owner of a dataset cannot be changed.'
      using errcode = '42501';
  end if;

  -- Only a moderator may approve or reject. A member may move a dataset
  -- into the queue, which is what the submission function does.
  if new.status is distinct from old.status
     and new.status <> 'pending'
     and new.status <> 'draft' then
    new.status := old.status;
  end if;

  -- The review decision belongs to the moderators alone.
  if new.reviewed_by is distinct from old.reviewed_by then
    new.reviewed_by := old.reviewed_by;
  end if;
  if new.reviewed_at is distinct from old.reviewed_at then
    new.reviewed_at := old.reviewed_at;
  end if;
  if new.moderation_note is distinct from old.moderation_note then
    new.moderation_note := old.moderation_note;
  end if;

  -- The counters are maintained by SYNTRIX, not by the member.
  if new.download_count is distinct from old.download_count then
    new.download_count := old.download_count;
  end if;
  if new.view_count is distinct from old.view_count then
    new.view_count := old.view_count;
  end if;

  return new;
end;
$$;

drop trigger if exists datasets_guard_update on public.datasets;

create trigger datasets_guard_update
  before update on public.datasets
  for each row
  execute function public.guard_dataset_update();

-- ─── A member's own draft may be submitted again ───────────────────────
-- The submission RPC writes through a SECURITY DEFINER function, so the
-- guard above lets the move from 'draft' or 'rejected' to 'pending' stand.
create or replace function public.can_submit_dataset(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.datasets d
     where d.id = target
       and d.uploaded_by = auth.uid()
       and d.status in ('draft', 'rejected')
  );
$$;

revoke execute on function public.can_submit_dataset(uuid) from public, anon;
grant execute on function public.can_submit_dataset(uuid) to authenticated;
