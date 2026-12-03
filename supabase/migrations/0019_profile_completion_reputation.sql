-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Profile completion reputation
--
-- The `profile_completed` rule in the reputation ledger needed a trigger:
-- reputation has to be earned when a member actually completes their
-- profile, not when somebody remembers to award it.
--
-- The trigger fires only when the profile's public fields change — never on
-- a `points` update — so awarding the points cannot re-trigger itself. The
-- ledger's unique index guarantees the award is made exactly once, and the
-- award is skipped when the member already has it.
--
-- A member who deletes their bio does not lose the points they already
-- earned; the award is one-off.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.award_profile_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_complete boolean;
begin
  -- A profile counts as complete when the member has given a name, a
  -- professional title, a short bio and at least one skill.
  v_complete :=
    coalesce(trim(new.full_name), '') <> ''
    and coalesce(trim(new.professional_title), '') <> ''
    and coalesce(trim(new.bio), '') <> ''
    and coalesce(array_length(new.skills, 1), 0) >= 1;

  if v_complete then
    perform public.award_reputation(
      new.id,
      'profile_completed',
      'profile',
      new.id::text,
      'Completed a public SYNTRIX profile'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_award_completion on public.profiles;

create trigger profiles_award_completion
  after update of full_name, professional_title, bio, skills on public.profiles
  for each row
  execute function public.award_profile_completion();

-- A member who signs up already complete should be paid the same as one who
-- fills the profile in later. The insert path needs the same check.
create or replace function public.award_profile_completion_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if
    coalesce(trim(new.full_name), '') <> ''
    and coalesce(trim(new.professional_title), '') <> ''
    and coalesce(trim(new.bio), '') <> ''
    and coalesce(array_length(new.skills, 1), 0) >= 1
  then
    perform public.award_reputation(
      new.id,
      'profile_completed',
      'profile',
      new.id::text,
      'Completed a public SYNTRIX profile'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_award_completion_insert on public.profiles;

create trigger profiles_award_completion_insert
  after insert on public.profiles
  for each row
  execute function public.award_profile_completion_on_insert();

-- ─── Profile completeness ────────────────────────────────────────────────
-- The member's own dashboard needs to show what is still missing.
create or replace function public.profile_completeness(target_profile uuid)
returns table(
  complete boolean,
  missing text[],
  percentage integer
)
language sql
stable
security definer
set search_path = public
as $$
  with parts as (
    select
      coalesce(trim(p.full_name), '') <> '' as has_name,
      coalesce(trim(p.professional_title), '') <> '' as has_title,
      coalesce(trim(p.bio), '') <> '' as has_bio,
      coalesce(array_length(p.skills, 1), 0) >= 1 as has_skills,
      coalesce(trim(p.city), '') <> '' or coalesce(trim(p.state), '') <> '' as has_location,
      coalesce(trim(p.avatar_url), '') <> '' as has_avatar,
      coalesce(trim(p.website), '') <> '' as has_website
    from public.profiles p
    where p.id = target_profile
  )
  select
    (has_name and has_title and has_bio and has_skills),
    array_remove(array[
      case when not has_name then 'Full name' end,
      case when not has_title then 'Professional title' end,
      case when not has_bio then 'Bio' end,
      case when not has_skills then 'At least one skill' end,
      case when not has_location then 'City or state' end,
      case when not has_avatar then 'Profile photo' end,
      case when not has_website then 'Website or portfolio link' end
    ], null),
    ((
      (case when has_name then 1 else 0 end)
      + (case when has_title then 1 else 0 end)
      + (case when has_bio then 1 else 0 end)
      + (case when has_skills then 1 else 0 end)
      + (case when has_location then 1 else 0 end)
      + (case when has_avatar then 1 else 0 end)
      + (case when has_website then 1 else 0 end)
    ) * 100) / 7
  from parts;
$$;

revoke execute on function public.profile_completeness(uuid) from public, anon;
grant execute on function public.profile_completeness(uuid) to authenticated;
