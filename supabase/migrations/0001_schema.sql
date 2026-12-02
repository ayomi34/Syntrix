-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Core schema
-- "Where Data Meets Discovery."
--
-- Relational schema for the SYNTRIX platform: profiles, organisations,
-- datasets, competitions, submissions, projects, community, learning,
-- notifications, certificates, audit logging and payment architecture.
-- Applied with: supabase db push   (or run in the SQL editor in order)
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ─── Shared helpers ────────────────────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Role check used by RLS policies. SECURITY DEFINER avoids recursive policy
-- evaluation on the profiles table.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'super_admin')
  );
$$;

create or replace function public.has_role(required text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = any(required)
  );
$$;

-- ─── Profiles ──────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (char_length(username) between 3 and 40 and username ~ '^[a-z0-9_]+$'),
  full_name text not null default '',
  professional_title text,
  bio text,
  country text not null default 'Nigeria',
  state text,
  city text,
  institution text,
  phone text,
  website text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  avatar_url text,
  role text not null default 'user'
    check (role in ('user','competition_organiser','dataset_moderator','community_moderator','admin','super_admin')),
  is_verified boolean not null default false,
  points integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_username_idx on public.profiles (username);
create index profiles_role_idx on public.profiles (role);
create index profiles_country_state_idx on public.profiles (country, state);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile whenever an auth user is created.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  base_username := lower(regexp_replace(
    coalesce(nullif(meta->>'username', ''), split_part(coalesce(new.email, 'member'), '@', 1)),
    '[^a-z0-9_]', '', 'g'));
  if char_length(base_username) < 3 then
    base_username := 'member';
  end if;
  final_username := left(base_username, 34);
  if exists (select 1 from public.profiles where username = final_username) then
    final_username := left(base_username, 27) || '_' || left(replace(gen_random_uuid()::text, '-', ''), 6);
  end if;

  insert into public.profiles (
    id, username, full_name, professional_title, country, state, city,
    institution, phone, skills, interests
  ) values (
    new.id,
    final_username,
    coalesce(nullif(meta->>'full_name', ''), ''),
    nullif(meta->>'professional_title', ''),
    coalesce(nullif(meta->>'country', ''), 'Nigeria'),
    nullif(meta->>'state', ''),
    nullif(meta->>'city', ''),
    nullif(meta->>'institution', ''),
    nullif(meta->>'phone', ''),
    case when jsonb_typeof(meta->'skills') = 'array'
      then (select array_agg(v) from jsonb_array_elements_text(meta->'skills') as v)
      else '{}'::text[] end,
    case when jsonb_typeof(meta->'interests') = 'array'
      then (select array_agg(v) from jsonb_array_elements_text(meta->'interests') as v)
      else '{}'::text[] end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Organisations ─────────────────────────────────────────────────────────

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  category text not null
    check (category in ('university','polytechnic','college_of_education','research_institute',
                        'technology_company','startup','government_agency','ngo','private_business')),
  description text,
  country text not null default 'Nigeria',
  state text,
  city text,
  address text,
  website text,
  logo_url text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending','verified','rejected','suspended')),
  verification_note text,
  verified_at timestamptz,
  submitted_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index organisations_status_idx on public.organisations (verification_status);
create index organisations_category_idx on public.organisations (category);
create trigger organisations_updated_at before update on public.organisations
  for each row execute function public.set_updated_at();

create table public.organisation_members (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  unique (organisation_id, profile_id)
);

create index organisation_members_profile_idx on public.organisation_members (profile_id);

-- ─── Datasets ──────────────────────────────────────────────────────────────

create table public.datasets (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null,
  category text not null
    check (category in ('population_demographics','education','agriculture','economy_finance',
                        'healthcare','transportation','technology','environment')),
  subcategory text,
  source_name text not null,
  source_url text,
  licence text not null default 'Publisher''s terms of use',
  collection_methodology text,
  geographic_coverage text not null default 'Nigeria',
  data_quality text,
  documentation_url text,
  file_format text,
  file_url text,
  file_path text,
  file_size bigint,
  row_count bigint,
  column_names text[],
  coverage_start date,
  coverage_end date,
  is_catalogue_entry boolean not null default false,
  uploaded_by uuid references public.profiles (id) on delete set null,
  organisation_id uuid references public.organisations (id) on delete set null,
  status text not null default 'pending'
    check (status in ('draft','pending','approved','rejected')),
  moderation_note text,
  download_count integer not null default 0,
  view_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index datasets_status_idx on public.datasets (status);
create index datasets_category_idx on public.datasets (category);
create index datasets_created_idx on public.datasets (created_at desc);
create index datasets_source_idx on public.datasets (source_name);
create trigger datasets_updated_at before update on public.datasets
  for each row execute function public.set_updated_at();

-- ─── Competitions ──────────────────────────────────────────────────────────

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  theme text,
  problem_statement text not null,
  background text,
  objectives text,
  rules text,
  dataset_id uuid references public.datasets (id) on delete set null,
  evaluation_metric text not null default 'rmse',
  evaluation_direction text not null default 'minimize'
    check (evaluation_direction in ('minimize','maximize')),
  submission_format text not null default 'CSV with columns: id, prediction',
  ground_truth_path text,
  starts_at timestamptz,
  deadline timestamptz,
  prize_description text,
  prize_amount_ngn numeric(14, 2),
  participation_type text not null default 'individual'
    check (participation_type in ('individual','team','both')),
  max_team_size integer not null default 1 check (max_team_size between 1 and 10),
  organiser_id uuid not null references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete set null,
  status text not null default 'draft'
    check (status in ('draft','upcoming','open','closed','judging','completed')),
  participant_count integer not null default 0,
  submission_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index competitions_status_idx on public.competitions (status);
create index competitions_deadline_idx on public.competitions (deadline);
create trigger competitions_updated_at before update on public.competitions
  for each row execute function public.set_updated_at();

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  name text not null,
  slug text not null,
  leader_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (competition_id, slug)
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('leader','member')),
  joined_at timestamptz not null default now(),
  unique (team_id, profile_id)
);

create index team_members_profile_idx on public.team_members (profile_id);

create table public.competition_participants (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  registered_at timestamptz not null default now(),
  check (profile_id is not null or team_id is not null)
);

create index competition_participants_comp_idx on public.competition_participants (competition_id);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  file_path text not null,
  file_name text not null,
  file_size bigint not null,
  score numeric,
  status text not null default 'queued'
    check (status in ('queued','scored','failed','pending_review')),
  error_message text,
  scored_at timestamptz,
  created_at timestamptz not null default now()
);

create index submissions_comp_idx on public.submissions (competition_id);
create index submissions_profile_idx on public.submissions (profile_id);
create index submissions_score_idx on public.submissions (competition_id, score);

-- Keep competition counters accurate.
create or replace function public.bump_competition_counters()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'competition_participants' then
    update public.competitions set participant_count = participant_count + 1 where id = new.competition_id;
  elsif tg_table_name = 'submissions' then
    update public.competitions set submission_count = submission_count + 1 where id = new.competition_id;
  end if;
  return new;
end;
$$;

create trigger participants_count after insert on public.competition_participants
  for each row execute function public.bump_competition_counters();
create trigger submissions_count after insert on public.submissions
  for each row execute function public.bump_competition_counters();

-- Ranked leaderboard per competition, honouring the metric direction.
create or replace function public.competition_leaderboard(comp_id uuid)
returns table (
  rank bigint,
  profile_id uuid,
  team_id uuid,
  display_name text,
  best_score numeric,
  submission_count bigint,
  last_submission_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with direction as (
    select evaluation_direction from public.competitions where id = comp_id
  ),
  best as (
    select
      s.competition_id,
      s.profile_id,
      s.team_id,
      case
        when (select evaluation_direction from direction) = 'minimize' then min(s.score)
        else max(s.score)
      end as best_score,
      count(*) as submission_count,
      max(s.created_at) as last_submission_at
    from public.submissions s
    where s.competition_id = comp_id
      and s.status = 'scored'
      and s.score is not null
    group by s.competition_id, s.profile_id, s.team_id
  )
  select
    row_number() over (
      order by
        case when (select evaluation_direction from direction) = 'minimize' then best_score end asc,
        case when (select evaluation_direction from direction) = 'maximize' then best_score end desc,
        last_submission_at asc
    ) as rank,
    b.profile_id,
    b.team_id,
    coalesce(t.name, p.username, 'Participant') as display_name,
    b.best_score,
    b.submission_count,
    b.last_submission_at
  from best b
  left join public.teams t on t.id = b.team_id
  left join public.profiles p on p.id = b.profile_id
  order by 1;
$$;

-- ─── Projects & portfolios ─────────────────────────────────────────────────

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  summary text not null,
  description text,
  repo_url text,
  demo_url text,
  thumbnail_url text,
  tags text[] not null default '{}',
  visibility text not null default 'public' check (visibility in ('public','private')),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','published','moderated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_owner_idx on public.projects (owner_id);
create index projects_status_idx on public.projects (status);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'collaborator',
  created_at timestamptz not null default now(),
  unique (project_id, profile_id)
);

-- ─── Community ─────────────────────────────────────────────────────────────

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  category text not null default 'discussion'
    check (category in ('question','discussion','showcase','research','collaboration','resource')),
  title text not null,
  body text not null,
  tags text[] not null default '{}',
  vote_count integer not null default 0,
  comment_count integer not null default 0,
  status text not null default 'published' check (status in ('published','moderated','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index posts_category_idx on public.posts (category);
create index posts_created_idx on public.posts (created_at desc);
create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  status text not null default 'published' check (status in ('published','removed')),
  created_at timestamptz not null default now()
);

create index comments_post_idx on public.comments (post_id);

create or replace function public.bump_post_counters()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if tg_table_name = 'post_votes' then
      update public.posts set vote_count = vote_count - old.value where id = old.post_id;
    end if;
    return old;
  end if;

  if tg_table_name = 'comments' and new.status = 'published' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id;
  elsif tg_table_name = 'post_votes' then
    update public.posts set vote_count = vote_count + new.value where id = new.post_id;
  end if;
  return new;
end;
$$;

create trigger comments_count after insert on public.comments
  for each row execute function public.bump_post_counters();

create table public.post_votes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  unique (post_id, profile_id)
);

create trigger post_votes_count after insert or delete on public.post_votes
  for each row execute function public.bump_post_counters();

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ─── Learning centre ───────────────────────────────────────────────────────

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null,
  category text not null,
  level text not null default 'beginner'
    check (level in ('beginner','intermediate','advanced')),
  duration_hours numeric(4, 1) not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  summary text,
  position integer not null default 0
);

create index modules_course_idx on public.modules (course_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  title text not null,
  content_md text not null default '',
  duration_minutes integer not null default 15,
  position integer not null default 0
);

create index lessons_module_idx on public.lessons (module_id);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  progress_pct integer not null default 0 check (progress_pct between 0 and 100),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (profile_id, course_id)
);

create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (profile_id, lesson_id)
);

-- ─── Certificates (verifiable, issued only on real completion) ─────────────

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    default upper(substr(md5(gen_random_uuid()::text), 1, 12)),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  competition_id uuid references public.competitions (id) on delete set null,
  title text not null,
  issued_at timestamptz not null default now(),
  check (course_id is not null or competition_id is not null)
);

create index certificates_profile_idx on public.certificates (profile_id);

-- ─── Notifications, announcements, moderation ──────────────────────────────

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_profile_idx on public.notifications (profile_id, is_read);

create or replace function public.send_notification(
  target uuid, title text, body text, link text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Users may only notify themselves; staff may notify anyone.
  if auth.uid() is null or (auth.uid() <> target and not public.is_admin()) then
    raise exception 'Not permitted to send notifications to this user';
  end if;
  insert into public.notifications (profile_id, title, body, link)
  values (target, title, body, link);
end;
$$;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_by uuid not null references public.profiles (id) on delete cascade,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  entity_type text not null check (entity_type in ('dataset','project','post','comment','competition','profile','organisation')),
  entity_id uuid not null,
  reason text not null,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  resolution_note text,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ─── AI usage tracking (OpenRouter abstraction) ────────────────────────────

create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  model text not null,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  created_at timestamptz not null default now()
);

create index ai_usage_profile_day_idx on public.ai_usage (profile_id, created_at desc);

-- ─── Payment architecture (not activated) ─────────────────────────────────
-- Orders are created in a pending state only. Live charging stays disabled
-- until Paystack/Flutterwave accounts are configured and tested.

create table public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('paystack','flutterwave')),
  purpose text not null,
  amount_ngn numeric(14, 2) not null check (amount_ngn > 0),
  currency text not null default 'NGN',
  provider_reference text,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','cancelled','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger payment_orders_updated_at before update on public.payment_orders
  for each row execute function public.set_updated_at();

-- ─── Convenience RPCs ──────────────────────────────────────────────────────

-- Public counter increments (rate-limited at the application layer).
create or replace function public.record_dataset_download(dataset_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.datasets set download_count = download_count + 1 where id = dataset_id;
$$;

create or replace function public.record_dataset_view(dataset_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.datasets set view_count = view_count + 1 where id = dataset_id;
$$;

-- Award reputation points for real platform actions.
create or replace function public.award_points(target uuid, amount integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set points = greatest(0, points + amount) where id = target;
$$;
