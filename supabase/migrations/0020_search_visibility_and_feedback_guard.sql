-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Search visibility, index naming and feedback guard
--
-- Three corrections that follow the Phase 2 verification pass.
--
-- 1. SEARCH VISIBILITY
--    Migration 0017 described unified search as returning only published
--    material, but the function was `security invoker`, so the caller's own
--    row-level security decided what was visible. For an administrator or a
--    dataset owner that meant a dataset still in moderation, a private
--    project or an unverified organisation could surface in search — which
--    contradicted what the search page tells the reader.
--
--    The function now applies the public visibility rule explicitly, for
--    every caller, on top of row-level security. Search is a catalogue
--    index: it shows what the platform has published, never what a privileged
--    account happens to be able to see. Staff reach unpublished material
--    through the administration screens, where it belongs.
--
-- 2. INDEX NAME
--    0017 created the profiles trigram index as `models_name_trgm_idx`, a
--    name left over from an earlier design. It is recreated here as
--    `profiles_username_trgm_idx`, and the old index is dropped if it is
--    still present.
--
-- 3. FEEDBACK GUARD
--    `dataset_ratings` and `dataset_reviews` only checked that the author
--    was the signed-in member; they never checked that the dataset was
--    published. A member could therefore rate and review their own dataset
--    while it was still pending, and that feedback would be waiting on the
--    page the moment it was approved. A trigger now refuses the write
--    unless the parent dataset is approved.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Unified search, restricted to published material ────────────────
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
    -- Datasets: published (approved) only.
    select
      'datasets'::text as module,
      d.id,
      d.title,
      nullif(d.description, '') as subtitle,
      '/datasets/' || d.slug as href,
      trim(coalesce(d.source_name, '') || ' - ' || coalesce(d.category, '')) as meta,
      greatest(
        similarity(lower(d.title), b.term),
        similarity(lower(coalesce(d.description, '')), b.term),
        similarity(lower(coalesce(d.source_name, '')), b.term)
      ) as rank
    from public.datasets d, bounds b
    where (module_filter is null or module_filter = 'datasets')
      and b.term <> ''
      and d.status = 'approved'
      and (
        lower(d.title) like '%' || b.term || '%'
        or lower(coalesce(d.description, '')) like '%' || b.term || '%'
        or lower(coalesce(d.source_name, '')) like '%' || b.term || '%'
        or lower(coalesce(d.category, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(d.column_names, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- Courses: published only.
    select
      'courses'::text,
      c.id,
      c.title,
      nullif(c.description, '') as subtitle,
      '/learning/' || c.slug as href,
      trim(coalesce(c.level, '') || ' - ' || coalesce(c.category, '')) as meta,
      greatest(
        similarity(lower(c.title), b.term),
        similarity(lower(coalesce(c.description, '')), b.term),
        similarity(lower(coalesce(c.category, '')), b.term)
      )
    from public.courses c, bounds b
    where (module_filter is null or module_filter = 'courses')
      and b.term <> ''
      and c.is_published is true
      and (
        lower(c.title) like '%' || b.term || '%'
        or lower(coalesce(c.description, '')) like '%' || b.term || '%'
        or lower(coalesce(c.category, '')) like '%' || b.term || '%'
        or lower(coalesce(c.level, '')) like '%' || b.term || '%'
      )

    union all

    -- Competitions: only the statuses the platform publishes.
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
      and cp.status in ('upcoming', 'open', 'closed', 'judging', 'completed')
      and (
        lower(cp.title) like '%' || b.term || '%'
        or lower(coalesce(cp.problem_statement, '')) like '%' || b.term || '%'
        or lower(coalesce(cp.theme, '')) like '%' || b.term || '%'
      )

    union all

    -- Projects: public and published.
    select
      'projects'::text,
      pj.id,
      pj.title,
      nullif(pj.summary, '') as subtitle,
      '/projects/' || pj.slug as href,
      trim(coalesce(pj.status, '') || ' - ' || array_to_string(coalesce(pj.tags, '{}'::text[]), ', ')) as meta,
      greatest(
        similarity(lower(pj.title), b.term),
        similarity(lower(coalesce(pj.summary, '')), b.term),
        similarity(lower(coalesce(pj.description, '')), b.term),
        similarity(lower(array_to_string(coalesce(pj.tags, '{}'::text[]), ' ')), b.term)
      )
    from public.projects pj, bounds b
    where (module_filter is null or module_filter = 'projects')
      and b.term <> ''
      and pj.visibility = 'public'
      and pj.status = 'published'
      and (
        lower(pj.title) like '%' || b.term || '%'
        or lower(coalesce(pj.summary, '')) like '%' || b.term || '%'
        or lower(coalesce(pj.description, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pj.tags, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- Community posts: published only.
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
      and pb.status = 'published'
      and (
        lower(pb.title) like '%' || b.term || '%'
        or lower(coalesce(pb.body, '')) like '%' || b.term || '%'
        or lower(array_to_string(coalesce(pb.tags, '{}'::text[]), ' ')) like '%' || b.term || '%'
      )

    union all

    -- People (public profile fields only).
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

    -- Organisations: verified only.
    select
      'organisations'::text,
      o.id,
      o.name,
      nullif(o.description, '') as subtitle,
      '/organisations/' || o.slug as href,
      trim(coalesce(o.category, '') || ' - ' || coalesce(o.city, '')) as meta,
      greatest(
        similarity(lower(o.name), b.term),
        similarity(lower(coalesce(o.description, '')), b.term),
        similarity(lower(coalesce(o.category, '')), b.term)
      )
    from public.organisations o, bounds b
    where (module_filter is null or module_filter = 'organisations')
      and b.term <> ''
      and o.verification_status = 'verified'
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

-- ─── 2. The profiles trigram index, correctly named ──────────────────────
drop index if exists public.models_name_trgm_idx;

create index if not exists profiles_username_trgm_idx
  on public.profiles using gin (username gin_trgm_ops);

-- ─── 3. Ratings and reviews only on published datasets ───────────────────
create or replace function public.guard_dataset_feedback_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select d.status into v_status
    from public.datasets d
   where d.id = new.dataset_id;

  if v_status is distinct from 'approved' then
    raise exception 'Only a published dataset can be rated or reviewed.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_dataset_feedback_status() from public, anon, authenticated;

drop trigger if exists dataset_ratings_status_guard on public.dataset_ratings;
create trigger dataset_ratings_status_guard
  before insert or update on public.dataset_ratings
  for each row execute function public.guard_dataset_feedback_status();

drop trigger if exists dataset_reviews_status_guard on public.dataset_reviews;
create trigger dataset_reviews_status_guard
  before insert or update on public.dataset_reviews
  for each row execute function public.guard_dataset_feedback_status();
