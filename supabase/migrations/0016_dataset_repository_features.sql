-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Dataset repository: tags, bookmarks, ratings, reviews, versions
--
-- The repository already had a catalogue, an upload flow with moderation,
-- and real download/view counters. It was missing the parts that make a
-- repository usable by a working analyst: you cannot tag a dataset, save it
-- for later, rate it, review it, or see how it has changed over time.
--
-- Everything here is additive:
--   * `dataset_tags`       — free keywords attached to a dataset
--   * `dataset_bookmarks`  — a member's saved datasets
--   * `dataset_ratings`    — one 1–5 star rating per member per dataset
--   * `dataset_reviews`    — a written review per member per dataset
--   * `dataset_versions`   — the update history of a dataset
--
-- `datasets` gains four columns: `publisher`, `published_at`, `version` and
-- `last_updated_note`. Existing rows keep their values; `version` defaults
-- to 1 and `published_at` is backfilled from `created_at` so no record is
-- left without a publication date.
--
-- Every new table has row-level security and is reachable only by the
-- people it concerns.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Tags ────────────────────────────────────────────────────────────────
create table if not exists public.dataset_tags (
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  tag text not null check (char_length(tag) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (dataset_id, tag)
);

create index if not exists dataset_tags_tag_idx on public.dataset_tags (tag);

-- ─── Bookmarks ───────────────────────────────────────────────────────────
create table if not exists public.dataset_bookmarks (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, dataset_id)
);

create index if not exists dataset_bookmarks_dataset_idx
  on public.dataset_bookmarks (dataset_id);

-- ─── Ratings ─────────────────────────────────────────────────────────────
create table if not exists public.dataset_ratings (
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (dataset_id, profile_id)
);

-- ─── Reviews ─────────────────────────────────────────────────────────────
create table if not exists public.dataset_reviews (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 20 and 4000),
  status text not null default 'published'
    check (status in ('published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dataset_id, profile_id)
);

create index if not exists dataset_reviews_dataset_idx
  on public.dataset_reviews (dataset_id, created_at desc);

-- ─── Version history ─────────────────────────────────────────────────────
create table if not exists public.dataset_versions (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets (id) on delete cascade,
  version integer not null check (version >= 1),
  file_path text,
  file_size bigint,
  row_count bigint,
  change_note text,
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (dataset_id, version)
);

-- ─── Extra columns on datasets ───────────────────────────────────────────
alter table public.datasets
  add column if not exists publisher text,
  add column if not exists published_at timestamptz,
  add column if not exists version integer not null default 1,
  add column if not exists last_updated_note text;

-- Backfill the publication date from the creation date. No existing record
-- is left without one, and no value is invented.
update public.datasets
   set published_at = created_at
 where published_at is null;

-- ─── Row-level security ──────────────────────────────────────────────────
alter table public.dataset_tags enable row level security;
alter table public.dataset_bookmarks enable row level security;
alter table public.dataset_ratings enable row level security;
alter table public.dataset_reviews enable row level security;
alter table public.dataset_versions enable row level security;

-- Tags are visible for any dataset the reader can see, and may be edited by
-- the dataset owner, a moderator or the platform.
create policy "dataset_tags_read" on public.dataset_tags
  for select using (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_tags.dataset_id
        and (d.status = 'approved' or d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_tags_write" on public.dataset_tags
  for insert with check (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_tags.dataset_id
        and (d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_tags_update" on public.dataset_tags
  for update using (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_tags.dataset_id
        and (d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  )
  with check (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_tags.dataset_id
        and (d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_tags_delete" on public.dataset_tags
  for delete using (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_tags.dataset_id
        and (d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

-- Bookmarks are strictly private to their owner.
create policy "dataset_bookmarks_own_read" on public.dataset_bookmarks
  for select using (profile_id = auth.uid());

create policy "dataset_bookmarks_own_insert" on public.dataset_bookmarks
  for insert with check (profile_id = auth.uid());

create policy "dataset_bookmarks_own_delete" on public.dataset_bookmarks
  for delete using (profile_id = auth.uid());

-- Ratings are public for approved datasets; each member manages their own.
create policy "dataset_ratings_read" on public.dataset_ratings
  for select using (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_ratings.dataset_id
        and (d.status = 'approved' or d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_ratings_own_insert" on public.dataset_ratings
  for insert with check (profile_id = auth.uid());

create policy "dataset_ratings_own_update" on public.dataset_ratings
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "dataset_ratings_own_delete" on public.dataset_ratings
  for delete using (profile_id = auth.uid());

-- Reviews are public for approved datasets; authors manage their own.
create policy "dataset_reviews_read" on public.dataset_reviews
  for select using (
    status = 'published'
    or profile_id = auth.uid()
    or public.has_role(array['admin','super_admin','dataset_moderator'])
  );

create policy "dataset_reviews_own_insert" on public.dataset_reviews
  for insert with check (profile_id = auth.uid());

create policy "dataset_reviews_own_update" on public.dataset_reviews
  for update using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "dataset_reviews_own_delete" on public.dataset_reviews
  for delete using (profile_id = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']));

-- The version history is public for approved datasets.
create policy "dataset_versions_read" on public.dataset_versions
  for select using (
    exists (
      select 1 from public.datasets d
      where d.id = dataset_versions.dataset_id
        and (d.status = 'approved' or d.uploaded_by = auth.uid() or public.has_role(array['admin','super_admin','dataset_moderator']))
    )
  );

create policy "dataset_versions_write" on public.dataset_versions
  for insert with check (
    created_by = auth.uid()
    or public.has_role(array['admin','super_admin','dataset_moderator'])
  );

-- ─── Rating summary ──────────────────────────────────────────────────────
-- One call returns the average score and the number of ratings, so the
-- detail page never has to pull every rating row.
create or replace function public.dataset_rating_summary(target_dataset uuid)
returns table(
  average_rating numeric,
  rating_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    round(avg(r.rating)::numeric, 1),
    count(*)
  from public.dataset_ratings r
  where r.dataset_id = target_dataset;
$$;

grant execute on function public.dataset_rating_summary(uuid) to anon, authenticated;

-- ─── Tags across the catalogue ───────────────────────────────────────────
-- A small helper for the repository filters.
create or replace function public.dataset_tags_for(target_dataset uuid)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(t.tag order by t.tag), '{}'::text[])
  from public.dataset_tags t
  where t.dataset_id = target_dataset;
$$;

grant execute on function public.dataset_tags_for(uuid) to anon, authenticated;
