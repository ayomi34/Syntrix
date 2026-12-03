-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Audited administration decisions
--
-- The Phase 1 audit found that the administration screens performed their
-- work in the browser: the interface updated `datasets`, `organisations` and
-- `reports` directly and then wrote its own row into `audit_logs`. That
-- second step is the problem. The audit trail was a client-side claim, not a
-- record the platform made, so it could be skipped, forged or attributed to
-- the wrong actor.
--
-- These three functions move the decision and the audit record into the
-- database. Each one:
--
--   * checks that the caller really is an administrator, inside the database;
--   * applies the change;
--   * writes the audit row itself, with `auth.uid()` as the actor;
--   * notifies the affected member;
--
-- so the browser can only ask for a decision, never assert one. `set_user_role`
-- already worked this way; this migration brings the remaining administration
-- screens onto the same footing.
--
-- No existing record is modified. The functions are new.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Shared helpers ──────────────────────────────────────────────────────
-- Raise unless the caller holds one of the supplied roles.
create or replace function public.require_role(required text[])
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to do this.' using errcode = '42501';
  end if;
  if not public.has_role(required) then
    raise exception 'You do not have permission to do this.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.require_role(text[]) from public, anon;
grant execute on function public.require_role(text[]) to authenticated;

-- ─── Dataset moderation ──────────────────────────────────────────────────
create or replace function public.admin_moderate_dataset(
  target uuid,
  decision text,
  moderation_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_uploader uuid;
  v_title text;
  -- `moderation_note` is both a parameter and a column on `datasets`, so the
  -- parameter is copied into a local variable to keep the two unambiguous.
  v_note text := moderation_note;
begin
  perform public.require_role(array['admin', 'super_admin', 'dataset_moderator']);

  if decision not in ('approved', 'rejected', 'pending') then
    raise exception 'Unknown moderation decision "%".', coalesce(decision, '')
      using errcode = '22023';
  end if;

  select uploaded_by, title into v_uploader, v_title
    from public.datasets where id = target;
  if not found then
    raise exception 'That dataset does not exist.' using errcode = 'P0002';
  end if;

  update public.datasets
     set status = decision,
         moderation_note = v_note,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'admin.dataset_' || decision,
    'datasets',
    target,
    jsonb_build_object('status', decision, 'note', v_note)
  );

  if v_uploader is not null then
    insert into public.notifications (profile_id, title, body, link)
    values (
      v_uploader,
      case
        when decision = 'approved' then 'Your dataset has been approved'
        else 'Dataset review decision'
      end,
      case
        when decision = 'approved'
          then '“' || v_title || '” is now live in the SYNTRIX repository.'
        else '“' || v_title || '” was not approved. '
             || coalesce(v_note, 'See the moderation guidelines.')
      end,
      '/dashboard/datasets'
    );
  end if;

  return decision;
end;
$$;

revoke execute on function public.admin_moderate_dataset(uuid, text, text) from public, anon;
grant execute on function public.admin_moderate_dataset(uuid, text, text) to authenticated;

-- ─── Organisation verification ───────────────────────────────────────────
create or replace function public.admin_verify_organisation(
  target uuid,
  decision text,
  verification_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_submitter uuid;
  v_name text;
  -- `verification_note` is also a column on `organisations`.
  v_note text := verification_note;
begin
  perform public.require_role(array['admin', 'super_admin']);

  if decision not in ('verified', 'rejected', 'pending') then
    raise exception 'Unknown verification decision "%".', coalesce(decision, '')
      using errcode = '22023';
  end if;

  select submitted_by, name into v_submitter, v_name
    from public.organisations where id = target;
  if not found then
    raise exception 'That organisation does not exist.' using errcode = 'P0002';
  end if;

  update public.organisations
     set verification_status = decision,
         verification_note = v_note,
         verified_at = case when decision = 'verified' then now() else null end,
         updated_at = now()
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'admin.organisation_' || decision,
    'organisations',
    target,
    jsonb_build_object('status', decision, 'note', v_note)
  );

  if v_submitter is not null then
    insert into public.notifications (profile_id, title, body, link)
    values (
      v_submitter,
      case
        when decision = 'verified' then 'Organisation verified: ' || v_name
        else 'Verification decision for ' || v_name
      end,
      case
        when decision = 'verified'
          then 'Your organisation is now verified on SYNTRIX. Verified organisations can publish competitions and share datasets.'
        else 'Your verification request was not approved. '
             || coalesce(verification_note, 'Contact support for details.')
      end,
      '/organisations'
    );
  end if;

  return decision;
end;
$$;

revoke execute on function public.admin_verify_organisation(uuid, text, text) from public, anon;
grant execute on function public.admin_verify_organisation(uuid, text, text) to authenticated;

-- ─── Report resolution ───────────────────────────────────────────────────
create or replace function public.admin_resolve_report(
  target uuid,
  decision text,
  resolution_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_reporter uuid;
  v_entity_type text;
  v_entity_id uuid;
  -- `resolution_note` is also a column on `reports`.
  v_note text := resolution_note;
begin
  perform public.require_role(array['admin', 'super_admin', 'community_moderator']);

  if decision not in ('resolved', 'dismissed') then
    raise exception 'Unknown report decision "%".', coalesce(decision, '')
      using errcode = '22023';
  end if;

  select reporter_id, entity_type, entity_id
    into v_reporter, v_entity_type, v_entity_id
    from public.reports where id = target;
  if not found then
    raise exception 'That report does not exist.' using errcode = 'P0002';
  end if;

  update public.reports
     set status = decision,
         resolution_note = v_note
   where id = target;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    v_actor,
    'admin.report_' || decision,
    'reports',
    target,
    jsonb_build_object(
      'status', decision,
      'note', v_note,
      'reported_entity_type', v_entity_type,
      'reported_entity_id', v_entity_id
    )
  );

  if v_reporter is not null then
    insert into public.notifications (profile_id, title, body, link)
    values (
      v_reporter,
      'Your report has been reviewed',
      case
        when decision = 'resolved'
          then 'Thank you — the item you reported was acted on.'
        else 'Thank you — we reviewed your report and did not find a problem.'
      end,
      '/community'
    );
  end if;

  return decision;
end;
$$;

revoke execute on function public.admin_resolve_report(uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;
