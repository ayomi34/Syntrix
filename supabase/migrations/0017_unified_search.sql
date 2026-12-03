-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Unified search
--
-- The Phase 1 audit found that "unified search" existed only as a route
-- that redirected to individual module listings. There was no search across
-- modules at all.
--
-- This migration adds a real cross-module search. A single Postgres function
-- searches every member-facing collection in one round trip and returns
-- normalised rows that the interface groups by module.
--
-- The function is `security invoker`, so the caller's own row-level security
-- applies to every row it touches. That means a dataset still in moderation,
-- an unpublished course, a private project, an unverified organisation and
-- an unpublished community post cannot appear in the results — the database
-- enforces it, not the interface. `profiles` exposes no private fields (the
-- member's phone number lives in `profile_private`), so a person search can
-- only ever reveal what the directory already shows.
--
-- Migration 0020 tightens this further: row-level security alone let an
-- administrator or an owner see their own unpublished material here, which
-- did not match what the search page promises. The function now applies the
-- public visibility rule explicitly, for every caller.
--
-- A trigram index backs the text matching so the search stays fast as the
-- catalogue grows.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Trigram support ─────────────────────────────────────────────────────
create extension if not exists pg_trgm with schema extensions;

-- ─── Search ──────────────────────────────────────────────────────────────
create or replace function public.unified_search(
  search_term text,
  result_limit integer default 40,
  module_filter text default null
)
returns table(
  module text,
  id uuid,
  title text,
  subtitle text,
  href text,
  meta text,
  rank real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with needle as (
    select lower(trim(coalesce(search_term, ''))) as term
  ),
  bounds as (
    select
      (select term from needle) as term,
      greatest(1, least(coalesce(result_limit, 40), 100)) as max_rows
  ),
  candidates as (
    -- Datasets
    select
      'datasets'::text as module,
      d.id,
      d.title,
      nullif(d.description, '') as subtitle,
      '/datasets/' || d.slug as href,
      trim(coalesce(d.source_name, '') || ' · ' || coalesce(d.category, '')) as meta,
      greatest(
        similarity(lower(d.title), b.term),
        similarity(lower(coalesce(d.description, '')), b.term),
        similarity(lower(coalesce(d.source_name, '')), b.term)
      ) as rank
    from public.datasets d, bounds b
    where (module_filter is null or module_filter = 'datasets')
      and b.term <> ''
      and (
        lower(d.title) like '%' || b.term || '%'
        or lower(coalesce(d.description, '')) like '%' || b.term || '%'
        or lower(coalesce(d.source_name, '')) like '%' || b.term || '%'
        or lower(coalesce(d.category, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(d.column_names, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- Courses
    select
      'courses'::text,
      c.id,
      c.title,
      nullif(c.description, '') as subtitle,
      '/learning/' || c.slug as href,
      trim(coalesce(c.level, '') || ' · ' || coalesce(c.category, '')) as meta,
      greatest(
        similarity(lower(c.title), b.term),
        similarity(lower(coalesce(c.description, '')), b.term),
        similarity(lower(coalesce(c.category, '')), b.term)
      )
    from public.courses c, bounds b
    where (module_filter is null or module_filter = 'courses')
      and b.term <> ''
      and (
        lower(c.title) like '%' || b.term || '%'
        or lower(coalesce(c.description, '')) like '%' || b.term || '%'
        or lower(coalesce(c.category, '')) like '%' || b.term || '%'
        or lower(coalesce(c.level, '')) like '%' || b.term || '%'
      )

    union all

    -- Competitions
    select
      'competitions'::text,
      cp.id,
      cp.title,
      nullif(cp.theme, '') as subtitle,
      '/competitions/' || cp.slug as href,
      coalesce(cp.status, '') as meta,
      greatest(
        similarity(lower(cp.title), b.term),
        similarity(lower(coalesce(cp.problem_statement, '')), b.term),
        similarity(lower(coalesce(cp.theme, '')), b.term)
      )
    from public.competitions cp, bounds b
    where (module_filter is null or module_filter = 'competitions')
      and b.term <> ''
      and (
        lower(cp.title) like '%' || b.term || '%'
        or lower(coalesce(cp.problem_statement, '')) like '%' || b.term || '%'
        or lower(coalesce(cp.theme, '')) like '%' || b.term || '%'
      )

    union all

    -- Projects
    select
      'projects'::text,
      pj.id,
      pj.title,
      nullif(pj.summary, '') as subtitle,
      '/projects/' || pj.slug as href,
      trim(coalesce(pj.status, '') || ' · ' || array_to_string(coalesce(pj.tags, '{}'::text[]), ', ')) as meta,
      greatest(
        similarity(lower(pj.title), b.term),
        similarity(lower(coalesce(pj.summary, '')), b.term),
        similarity(lower(coalesce(pj.description, '')), b.term),
        similarity(lower(array_to_string(coalesce(pj.tags, '{}'::text[]), ' ')), b.term)
      )
    from public.projects pj, bounds b
    where (module_filter is null or module_filter = 'projects')
      and b.term <> ''
      and (
        lower(pj.title) like '%' || b.term || '%'
        or lower(coalesce(pj.summary, '')) like '%' || b.term || '%'
        or lower(coalesce(pj.description, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pj.tags, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- Community posts
    select
      'community'::text,
      pb.id,
      pb.title,
      nullif(pb.body, '') as subtitle,
      '/community/' || pb.id::text as href,
      coalesce(pb.category, '') as meta,
      greatest(
        similarity(lower(pb.title), b.term),
        similarity(lower(coalesce(pb.body, '')), b.term),
        similarity(lower(array_to_string(coalesce(pb.tags, '{}'::text[]), ' ')), b.term)
      )
    from public.posts pb, bounds b
    where (module_filter is null or module_filter = 'community')
      and b.term <> ''
      and (
        lower(pb.title) like '%' || b.term || '%'
        or lower(coalesce(pb.body, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pb.tags, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- People (public profile fields only)
    select
      'people'::text,
      pf.id,
      coalesce(nullif(pf.full_name, ''), pf.username) as title,
      nullif(pf.professional_title, '') as subtitle,
      '/people/' || pf.username as href,
      trim(coalesce(pf.city, '') || ' ' || coalesce(pf.state, '')) as meta,
      greatest(
        similarity(lower(coalesce(nullif(pf.full_name, ''), pf.username)), b.term),
        similarity(lower(pf.username), b.term),
        similarity(lower(coalesce(pf.professional_title, '')), b.term),
        similarity(lower(array_to_string(coalesce(pf.skills, '{}'::text[]), ' ')), b.term)
      )
    from public.profiles pf, bounds b
    where (module_filter is null or module_filter = 'people')
      and b.term <> ''
      and (
        lower(pf.username) like '%' || b.term || '%'
        or lower(coalesce(pf.full_name, '')) like '%' || b.term || '%'
        or lower(coalesce(pf.professional_title, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pf.skills, '{}'::text[]), ' ')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pf.interests, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- Organisations
    select
      'organisations'::text,
      o.id,
      o.name,
      nullif(o.description, '') as subtitle,
      '/organisations/' || o.slug as href,
      trim(coalesce(o.category, '') || ' · ' || coalesce(o.city, '')) as meta,
      greatest(
        similarity(lower(o.name), b.term),
        similarity(lower(coalesce(o.description, '')), b.term),
        similarity(lower(coalesce(o.category, '')), b.term)
      )
    from public.organisations o, bounds b
    where (module_filter is null or module_filter = 'organisations')
      and b.term <> ''
      and (
        lower(o.name) like '%' || b.term || '%'
        or lower(coalesce(o.description, '')) like '%' || b.term || '%'
        or lower(coalesce(o.category, '')) like '%' || b.term || '%'
      )
  )
  select
    c.module,
    c.id,
    c.title,
    c.subtitle,
    c.href,
    c.meta,
    c.rank
  from candidates c, bounds b
  where c.module is not null
  order by c.rank desc, c.title asc
  limit (select max_rows from bounds);
$$;

revoke execute on function public.unified_search(text, integer, text) from public;
grant execute on function public.unified_search(text, integer, text) to anon, authenticated;

-- ─── Supporting indexes ──────────────────────────────────────────────────
create index if not exists datasets_title_trgm_idx
  on public.datasets using gin (title gin_trgm_ops);
create index if not exists courses_title_trgm_idx
  on public.courses using gin (title gin_trgm_ops);
create index if not exists competitions_title_trgm_idx
  on public.competitions using gin (title gin_trgm_ops);
create index if not exists projects_title_trgm_idx
  on public.projects using gin (title gin_trgm_ops);
-- The name matches the column it indexes. Migration 0020 also drops the
-- earlier `models_name_trgm_idx` if an older installation still carries it.
create index if not exists profiles_username_trgm_idx
  on public.profiles using gin (username gin_trgm_ops);
