-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX 2.0 — Phase 1: dataset platform and developer API
--
-- The Phase 3 audit found the repository functional but incomplete against
-- the SYNTRIX 2.0 brief. This migration adds the parts of the schema that
-- the new interfaces need:
--
--   * developer API keys, their scopes and the request history behind them
--   * public and private datasets
--   * contributors and attribution
--   * named personal collections
--   * the draft / submitted / reviewed states of the moderation workflow
--
-- No existing row is changed. Every new table arrives with row-level
-- security, and the rules that decide whether a dataset may be read through
-- the API live in the database, not in a route handler.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Developer API keys ─────────────────────────────────────────────────
-- The plaintext key is shown once, at creation, and never stored. What is
-- stored is a SHA-256 hash and the first few characters, which are used to
-- find the candidate row before the hash is compared.
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 80),
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default array['datasets:read']::text[],
  last_used_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists api_keys_profile_idx
  on public.api_keys (profile_id, created_at desc);

create table if not exists public.api_requests (
  id bigserial primary key,
  api_key_id uuid references public.api_keys(id) on delete set null,
  profile_id uuid references public.profiles(id) on delete set null,
  method text not null,
  path text not null,
  status_code integer not null,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists api_requests_key_idx
  on public.api_requests (api_key_id, created_at desc);
create index if not exists api_requests_profile_idx
  on public.api_requests (profile_id, created_at desc);

-- ─── Dataset visibility and the moderation workflow's states ────────────
alter table public.datasets
  add column if not exists visibility text not null default 'public';
alter table public.datasets
  add column if not exists submitted_at timestamptz;
alter table public.datasets
  add column if not exists reviewed_at timestamptz;
alter table public.datasets
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

update public.datasets
   set visibility = 'public'
 where visibility is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'datasets_visibility_check'
       and conrelid = 'public.datasets'::regclass
  ) then
    alter table public.datasets
      add constraint datasets_visibility_check
      check (visibility in ('public', 'private'));
  end if;
end;
$$;

-- ─── Contributors ───────────────────────────────────────────────────────
create table if not exists public.dataset_contributors (
  dataset_id uuid not null references public.datasets(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'contributor'
    check (role in ('owner', 'contributor', 'curator', 'maintainer')),
  credited_name text,
  created_at timestamptz not null default now(),
  primary key (dataset_id, profile_id)
);

create index if not exists dataset_contributors_profile_idx
  on public.dataset_contributors (profile_id);

-- ─── Personal collections ───────────────────────────────────────────────
create table if not exists public.dataset_collections (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  slug text not null,
  description text,
  visibility text not null default 'private'
    check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  unique (profile_id, slug)
);

create table if not exists public.dataset_collection_items (
  collection_id uuid not null references public.dataset_collections(id) on delete cascade,
  dataset_id uuid not null references public.datasets(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, dataset_id)
);

create index if not exists dataset_collection_items_dataset_idx
  on public.dataset_collection_items (dataset_id);

-- ─── Row-level security ─────────────────────────────────────────────────
alter table public.api_keys enable row level security;
alter table public.api_requests enable row level security;
alter table public.dataset_contributors enable row level security;
alter table public.dataset_collections enable row level security;
alter table public.dataset_collection_items enable row level security;

-- A member sees and manages their own keys, and nobody else's.
create policy "api_keys_own_read" on public.api_keys
  for select using (profile_id = auth.uid());

create policy "api_keys_own_insert" on public.api_keys
  for insert with check (profile_id = auth.uid());

create policy "api_keys_own_update" on public.api_keys
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "api_keys_own_delete" on public.api_keys
  for delete using (profile_id = auth.uid());

-- The request history is written by the server with the service role; a
-- member may read their own history and nobody else's.
create policy "api_requests_own_read" on public.api_requests
  for select using (profile_id = auth.uid());

-- Contributors are visible on the dataset's own page.
create policy "dataset_contributors_read" on public.dataset_contributors
  for select using (
    exists (
      select 1 from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.status = 'approved' or d.uploaded_by = auth.uid()
              or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_contributors_write" on public.dataset_contributors
  for insert with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_contributors_update" on public.dataset_contributors
  for update using (
    profile_id = auth.uid()
    or exists (
      select 1 from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  ) with check (
    profile_id = auth.uid()
    or exists (
      select 1 from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_contributors_delete" on public.dataset_contributors
  for delete using (
    profile_id = auth.uid()
    or exists (
      select 1 from public.datasets d
       where d.id = dataset_contributors.dataset_id
         and (d.uploaded_by = auth.uid()
              or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_collections_own_read" on public.dataset_collections
  for select using (profile_id = auth.uid() or visibility = 'public');

create policy "dataset_collections_own_insert" on public.dataset_collections
  for insert with check (profile_id = auth.uid());

create policy "dataset_collections_own_update" on public.dataset_collections
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "dataset_collections_own_delete" on public.dataset_collections
  for delete using (profile_id = auth.uid());

create policy "dataset_collection_items_read" on public.dataset_collection_items
  for select using (
    exists (
      select 1 from public.dataset_collections c
       where c.id = dataset_collection_items.collection_id
         and (c.profile_id = auth.uid() or c.visibility = 'public')
    )
  );

create policy "dataset_collection_items_write" on public.dataset_collection_items
  for insert with check (
    exists (
      select 1 from public.dataset_collections c
       where c.id = dataset_collection_items.collection_id
         and c.profile_id = auth.uid()
    )
  );

create policy "dataset_collection_items_delete" on public.dataset_collection_items
  for delete using (
    exists (
      select 1 from public.dataset_collections c
       where c.id = dataset_collection_items.collection_id
         and c.profile_id = auth.uid()
    )
  );

-- ─── Who may read a dataset, including through the API ─────────────────
-- One rule, in the database. The API route asks this function rather than
-- repeating the conditions in TypeScript.
create or replace function public.api_dataset_access(
  target uuid,
  requester uuid
)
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
       and (
         (d.status = 'approved' and d.visibility = 'public')
         or d.uploaded_by = requester
         or (requester is not null
             and public.has_role(array['admin','super_admin','dataset_moderator']))
       )
  );
$$;

revoke execute on function public.api_dataset_access(uuid, uuid) from public, anon;
grant execute on function public.api_dataset_access(uuid, uuid) to anon, authenticated;

-- ─── API key management ─────────────────────────────────────────────────
-- The plaintext key is generated by the server and never reaches the
-- database: only its SHA-256 hash and the display prefix are stored.
create or replace function public.create_api_key(
  key_name text,
  key_prefix text,
  key_hash text,
  key_scopes text[] default array['datasets:read']::text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to create an API key.' using errcode = '42501';
  end if;

  insert into public.api_keys (profile_id, name, key_prefix, key_hash, scopes)
  values (auth.uid(), key_name, key_prefix, key_hash, key_scopes)
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'api.key_created',
    'api_keys',
    v_id::text,
    jsonb_build_object('name', key_name, 'scopes', key_scopes)
  );

  return v_id;
end;
$$;

revoke execute on function public.create_api_key(text, text, text, text[]) from public, anon;
grant execute on function public.create_api_key(text, text, text, text[]) to authenticated;

create or replace function public.revoke_api_key(target uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to revoke an API key.' using errcode = '42501';
  end if;

  update public.api_keys
     set revoked_at = now()
   where id = target
     and profile_id = auth.uid()
     and revoked_at is null;

  if not found then
    raise exception 'That API key does not exist.' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (auth.uid(), 'api.key_revoked', 'api_keys', target::text);

  return true;
end;
$$;

revoke execute on function public.revoke_api_key(uuid) from public, anon;
grant execute on function public.revoke_api_key(uuid) to authenticated;

-- Usage statistics for the key owner's own keys.
create or replace function public.api_key_usage(target uuid default null)
returns table(
  key_id uuid,
  key_name text,
  requests bigint,
  last_used_at timestamptz,
  errors bigint,
  avg_duration_ms numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    k.id,
    k.name,
    count(r.id),
    max(r.created_at),
    count(*) filter (where r.status_code >= 400),
    coalesce(round(avg(r.duration_ms)::numeric, 1), 0)
  from public.api_keys k
  left join public.api_requests r on r.api_key_id = k.id
 where k.profile_id = auth.uid()
   and (target is null or k.id = target)
 group by k.id, k.name
 order by k.created_at desc;
$$;

revoke execute on function public.api_key_usage(uuid) from public, anon;
grant execute on function public.api_key_usage(uuid) to authenticated;

-- ─── Draft and review states ────────────────────────────────────────────
-- The moderation decision writes the reviewer and the review time, so the
-- dataset page can show when a submission was handled.
create or replace function public.record_dataset_review(
  target uuid,
  decision text,
  note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_role(array['admin', 'super_admin', 'dataset_moderator']);

  if decision not in ('approved', 'rejected', 'pending') then
    raise exception 'Unknown moderation decision "%".', coalesce(decision, '')
      using errcode = '22023';
  end if;

  update public.datasets
     set status = decision,
         moderation_note = note,
         submitted_at = coalesce(submitted_at, now()),
         reviewed_at = case when decision = 'pending' then null else now() end,
         reviewed_by = case when decision = 'pending' then null else auth.uid() end,
         updated_at = now()
   where id = target;

  if not found then
    raise exception 'That dataset does not exist.' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'admin.dataset_' || decision,
    'datasets',
    target,
    jsonb_build_object('status', decision, 'note', note)
  );

  return decision;
end;
$$;

revoke execute on function public.record_dataset_review(uuid, text, text) from public, anon;
grant execute on function public.record_dataset_review(uuid, text, text) to authenticated;
