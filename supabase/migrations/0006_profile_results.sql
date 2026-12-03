-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Public profile activity results
-- ═══════════════════════════════════════════════════════════════════════════
-- A public profile needs to show a member's competition record: which
-- competitions they entered, the rank they reached and their best score.
--
-- The `submissions` table is not publicly readable — its RLS policy only
-- allows a participant, their team, an administrator or a competition
-- organiser to read rows. A visitor looking at someone else's profile is
-- none of those, so the profile page could never show real results.
--
-- `competition_leaderboard` is SECURITY DEFINER and already exposes exactly
-- the public information a leaderboard needs. This function reuses it so a
-- profile can report the same ranks without widening `submissions`.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.profile_competition_results(target_profile uuid)
returns table (
  competition_id uuid,
  competition_slug text,
  competition_title text,
  competition_status text,
  evaluation_metric text,
  evaluation_direction text,
  best_score numeric,
  rank bigint,
  total_ranked bigint,
  submission_count bigint,
  last_submission_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with my_teams as (
    select tm.team_id
    from public.team_members tm
    where tm.profile_id = target_profile
  ),
  my_competitions as (
    select distinct cp.competition_id
    from public.competition_participants cp
    where cp.profile_id = target_profile
       or cp.team_id in (select team_id from my_teams)
  ),
  boards as (
    select mc.competition_id, lb.*
    from my_competitions mc
    cross join lateral public.competition_leaderboard(mc.competition_id) lb
  ),
  mine as (
    select b.*
    from boards b
    where b.profile_id = target_profile
       or b.team_id in (select team_id from my_teams)
  )
  select
    c.id,
    c.slug,
    c.title,
    c.status,
    c.evaluation_metric,
    c.evaluation_direction,
    m.best_score,
    m.rank,
    (select count(*) from boards b where b.competition_id = m.competition_id),
    m.submission_count,
    m.last_submission_at
  from mine m
  join public.competitions c on c.id = m.competition_id
  order by m.rank asc nulls last, m.last_submission_at desc nulls last;
$$;

grant execute on function public.profile_competition_results(uuid) to anon, authenticated;
