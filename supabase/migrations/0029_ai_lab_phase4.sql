-- ─── Phase 4 — SYNTRIX AI Lab ──────────────────────────────────────────────
-- Reuses the existing `ai_usage` table and OpenRouter integration. Adds
-- user-owned workspaces for datasets, conversations, analyses, charts,
-- reports, saved code, executions and research projects.
--
-- Every table is owner-scoped through RLS. Nothing here is readable across
-- users except a report that its owner explicitly publishes.
--
-- The migration is additive: no existing table, column or row is dropped.

-- ─── 1. Workspace ─────────────────────────────────────────────────────────

create table if not exists public.ai_workspaces (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null default 'My AI Lab',
  default_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger ai_workspaces_updated_at before update on public.ai_workspaces
  for each row execute function public.set_updated_at();

-- Idempotent workspace provisioning used by the lab pages and APIs.
create or replace function public.ensure_ai_workspace()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  insert into public.ai_workspaces (profile_id)
  values (auth.uid())
  on conflict (profile_id) do update set profile_id = excluded.profile_id
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.ensure_ai_workspace() from anon;
grant execute on function public.ensure_ai_workspace() to authenticated;

-- ─── 2. Datasets ──────────────────────────────────────────────────────────

create table if not exists public.ai_datasets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  source text not null default 'upload' check (source in ('upload', 'repository')),
  repository_dataset_id uuid references public.datasets (id) on delete set null,
  storage_path text,
  file_name text,
  file_size bigint check (file_size is null or file_size >= 0),
  row_count integer not null default 0 check (row_count >= 0),
  column_count integer not null default 0 check (column_count >= 0),
  columns jsonb not null default '[]'::jsonb,
  preview jsonb not null default '[]'::jsonb,
  checksum text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_datasets_owner_idx on public.ai_datasets (profile_id, created_at desc);
create index if not exists ai_datasets_repository_idx on public.ai_datasets (repository_dataset_id);
create unique index if not exists ai_datasets_owner_checksum_idx
  on public.ai_datasets (profile_id, checksum)
  where checksum is not null;

create trigger ai_datasets_updated_at before update on public.ai_datasets
  for each row execute function public.set_updated_at();

-- ─── 3. Conversations ─────────────────────────────────────────────────────

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tool text not null default 'assistant'
    check (tool in ('assistant', 'analyst', 'python', 'sql', 'research', 'visualisation', 'statistics', 'report')),
  title text not null default 'New conversation',
  dataset_id uuid references public.ai_datasets (id) on delete set null,
  model text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_conversations_owner_idx
  on public.ai_conversations (profile_id, updated_at desc);
create index if not exists ai_conversations_dataset_idx on public.ai_conversations (dataset_id);

create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  model text,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_messages_conversation_idx
  on public.ai_messages (conversation_id, created_at);

-- ─── 4. Analyses and charts ───────────────────────────────────────────────

create table if not exists public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  dataset_id uuid not null references public.ai_datasets (id) on delete cascade,
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  tool text not null default 'analyst' check (tool in ('analyst', 'statistics', 'visualisation')),
  question text,
  plan jsonb not null default '{}'::jsonb,
  results jsonb not null default '{}'::jsonb,
  summary text,
  status text not null default 'completed' check (status in ('completed', 'failed')),
  model text,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_analyses_owner_idx on public.ai_analyses (profile_id, created_at desc);
create index if not exists ai_analyses_dataset_idx on public.ai_analyses (dataset_id);

create table if not exists public.ai_charts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  dataset_id uuid not null references public.ai_datasets (id) on delete cascade,
  analysis_id uuid references public.ai_analyses (id) on delete set null,
  title text not null,
  chart_type text not null
    check (chart_type in ('bar', 'line', 'pie', 'scatter', 'histogram', 'box', 'heatmap', 'area', 'frequency')),
  spec jsonb not null default '{}'::jsonb,
  data jsonb not null default '{}'::jsonb,
  options jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_charts_owner_idx on public.ai_charts (profile_id, created_at desc);
create index if not exists ai_charts_dataset_idx on public.ai_charts (dataset_id);

-- ─── 5. Reports ───────────────────────────────────────────────────────────

create table if not exists public.ai_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  dataset_id uuid references public.ai_datasets (id) on delete set null,
  analysis_id uuid references public.ai_analyses (id) on delete set null,
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'final')),
  sections jsonb not null default '[]'::jsonb,
  summary text,
  model text,
  version integer not null default 1 check (version >= 1),
  is_public boolean not null default false,
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_reports_owner_idx on public.ai_reports (profile_id, updated_at desc);
create index if not exists ai_reports_public_idx on public.ai_reports (share_token) where is_public;

create trigger ai_reports_updated_at before update on public.ai_reports
  for each row execute function public.set_updated_at();

create table if not exists public.ai_report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.ai_reports (id) on delete cascade,
  version integer not null check (version >= 1),
  title text not null,
  sections jsonb not null default '[]'::jsonb,
  summary text,
  model text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (report_id, version)
);

create index if not exists ai_report_versions_report_idx
  on public.ai_report_versions (report_id, version desc);

-- ─── 6. Saved code and execution history ──────────────────────────────────

create table if not exists public.ai_saved_code (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  language text not null check (language in ('python', 'sql')),
  title text not null,
  code text not null,
  notes text,
  dataset_id uuid references public.ai_datasets (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_saved_code_owner_idx on public.ai_saved_code (profile_id, created_at desc);

create trigger ai_saved_code_updated_at before update on public.ai_saved_code
  for each row execute function public.set_updated_at();

create table if not exists public.ai_executions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  language text not null check (language in ('python', 'sql')),
  code text not null,
  dataset_id uuid references public.ai_datasets (id) on delete set null,
  status text not null
    check (status in ('succeeded', 'failed', 'timeout', 'unavailable', 'error')),
  stdout text,
  stderr text,
  result jsonb not null default '{}'::jsonb,
  duration_ms integer,
  exit_code integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_executions_owner_idx
  on public.ai_executions (profile_id, created_at desc);

-- ─── 7. Research ──────────────────────────────────────────────────────────

create table if not exists public.research_projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.ai_workspaces (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  research_question text,
  objectives text[] not null default '{}',
  status text not null default 'planning'
    check (status in ('planning', 'active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists research_projects_owner_idx
  on public.research_projects (profile_id, updated_at desc);

create trigger research_projects_updated_at before update on public.research_projects
  for each row execute function public.set_updated_at();

create table if not exists public.research_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  kind text not null default 'note'
    check (kind in ('note', 'question', 'method', 'literature', 'output', 'source')),
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists research_notes_project_idx
  on public.research_notes (project_id, created_at desc);

create trigger research_notes_updated_at before update on public.research_notes
  for each row execute function public.set_updated_at();

-- ─── 8. Usage log extension ───────────────────────────────────────────────

alter table public.ai_usage
  add column if not exists tool text not null default 'assistant',
  add column if not exists status text not null default 'ok'
    check (status in ('ok', 'error', 'rate_limited')),
  add column if not exists latency_ms integer,
  add column if not exists cost_usd numeric(12, 6),
  add column if not exists conversation_id uuid
    references public.ai_conversations (id) on delete set null;

create index if not exists ai_usage_tool_idx on public.ai_usage (tool, created_at desc);

-- ─── 9. Row level security ────────────────────────────────────────────────

alter table public.ai_workspaces enable row level security;
alter table public.ai_datasets enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_analyses enable row level security;
alter table public.ai_charts enable row level security;
alter table public.ai_reports enable row level security;
alter table public.ai_report_versions enable row level security;
alter table public.ai_saved_code enable row level security;
alter table public.ai_executions enable row level security;
alter table public.research_projects enable row level security;
alter table public.research_notes enable row level security;

-- Workspaces: strictly private to the owner.
drop policy if exists ai_workspaces_own on public.ai_workspaces;
create policy ai_workspaces_own on public.ai_workspaces
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- Directly-owned resources.
do $$
declare
  t text;
begin
  foreach t in array array[
    'ai_datasets', 'ai_conversations', 'ai_analyses', 'ai_charts',
    'ai_saved_code', 'ai_executions', 'research_projects'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format(
      'create policy %I on public.%I for all using (profile_id = auth.uid()) with check (profile_id = auth.uid())',
      t || '_own', t
    );
  end loop;
end;
$$;

-- Messages inherit their conversation's owner.
drop policy if exists ai_messages_own on public.ai_messages;
create policy ai_messages_own on public.ai_messages
  for all
  using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id and c.profile_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id and c.profile_id = auth.uid()
    )
  );

-- Report versions inherit the report owner.
drop policy if exists ai_report_versions_own on public.ai_report_versions;
create policy ai_report_versions_own on public.ai_report_versions
  for all
  using (
    exists (
      select 1 from public.ai_reports r
      where r.id = ai_report_versions.report_id and r.profile_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.ai_reports r
      where r.id = ai_report_versions.report_id and r.profile_id = auth.uid()
    )
  );

-- Reports: owner controls everything; published reports are readable by anyone.
drop policy if exists ai_reports_own on public.ai_reports;
create policy ai_reports_own on public.ai_reports
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

drop policy if exists ai_reports_public_read on public.ai_reports;
create policy ai_reports_public_read on public.ai_reports
  for select using (is_public = true and share_token is not null);

-- Research notes inherit the project owner.
drop policy if exists research_notes_own on public.research_notes;
create policy research_notes_own on public.research_notes
  for all
  using (
    exists (
      select 1 from public.research_projects p
      where p.id = research_notes.project_id and p.profile_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.research_projects p
      where p.id = research_notes.project_id and p.profile_id = auth.uid()
    )
  );

-- ─── 10. Privileges ───────────────────────────────────────────────────────

revoke all on public.ai_workspaces, public.ai_datasets, public.ai_conversations,
  public.ai_messages, public.ai_analyses, public.ai_charts, public.ai_reports,
  public.ai_report_versions, public.ai_saved_code, public.ai_executions,
  public.research_projects, public.research_notes from anon;

grant select, insert, update, delete on public.ai_workspaces, public.ai_datasets,
  public.ai_conversations, public.ai_messages, public.ai_analyses, public.ai_charts,
  public.ai_reports, public.ai_report_versions, public.ai_saved_code,
  public.ai_executions, public.research_projects, public.research_notes
  to authenticated;

-- Anonymous visitors may open a shared report only.
grant select on public.ai_reports to anon;

-- ─── 11. Dataset storage ──────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ai-datasets',
  'ai-datasets',
  false,
  52428800,
  array[
    'text/csv',
    'text/tab-separated-values',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ai_datasets_storage_read on storage.objects;
create policy ai_datasets_storage_read on storage.objects
  for select using (
    bucket_id = 'ai-datasets' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ai_datasets_storage_insert on storage.objects;
create policy ai_datasets_storage_insert on storage.objects
  for insert with check (
    bucket_id = 'ai-datasets' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ai_datasets_storage_update on storage.objects;
create policy ai_datasets_storage_update on storage.objects
  for update using (
    bucket_id = 'ai-datasets' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ai_datasets_storage_delete on storage.objects;
create policy ai_datasets_storage_delete on storage.objects
  for delete using (
    bucket_id = 'ai-datasets' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ─── 12. Rollback notes (manual) ──────────────────────────────────────────
-- Additive migration; existing data is untouched. To reverse:
--   1. drop policies ai_* / research_notes_own and the four storage policies;
--   2. drop tables research_notes, research_projects, ai_executions,
--      ai_saved_code, ai_report_versions, ai_reports, ai_charts, ai_analyses,
--      ai_messages, ai_conversations, ai_datasets, ai_workspaces;
--   3. drop function ensure_ai_workspace();
--   4. delete the ai-datasets storage bucket (after exporting any objects);
--   5. alter table ai_usage drop column tool, status, latency_ms, cost_usd,
--      conversation_id.
