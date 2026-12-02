-- ═══════════════════════════════════════════════════════════════════════════
-- SYNTRIX — Privacy hardening
--
-- 1. Phone numbers move to a private table (profile_private) readable only by
--    the owner and administrators. Public profile reads can no longer expose
--    contact data through the API, matching the privacy policy.
-- 2. Corrects the vote-count trigger to handle DELETE safely.
-- 3. Re-provisions the signup trigger so phone goes to profile_private.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Private contact data ──────────────────────────────────────────────────

create table if not exists public.profile_private (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profile_private enable row level security;

drop trigger if exists profile_private_updated_at on public.profile_private;
create trigger profile_private_updated_at before update on public.profile_private
  for each row execute function public.set_updated_at();

drop policy if exists "profile_private_own_read" on public.profile_private;
create policy "profile_private_own_read" on public.profile_private
  for select using (profile_id = auth.uid() or public.is_admin());
drop policy if exists "profile_private_own_insert" on public.profile_private;
create policy "profile_private_own_insert" on public.profile_private
  for insert with check (profile_id = auth.uid() or public.is_admin());
drop policy if exists "profile_private_own_update" on public.profile_private;
create policy "profile_private_own_update" on public.profile_private
  for update using (profile_id = auth.uid() or public.is_admin())
  with check (profile_id = auth.uid() or public.is_admin());
drop policy if exists "profile_private_admin_delete" on public.profile_private;
create policy "profile_private_admin_delete" on public.profile_private
  for delete using (public.is_admin());

-- Migrate any phone data that already exists, then drop the public column.
insert into public.profile_private (profile_id, phone)
select id, phone from public.profiles where phone is not null
on conflict (profile_id) do update set phone = excluded.phone;

alter table public.profiles drop column if exists phone;

-- ─── Vote counter fix (safe on INSERT and DELETE) ──────────────────────────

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

-- ─── Signup trigger: phone goes to profile_private ─────────────────────────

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
    institution, skills, interests
  ) values (
    new.id,
    final_username,
    coalesce(nullif(meta->>'full_name', ''), ''),
    nullif(meta->>'professional_title', ''),
    coalesce(nullif(meta->>'country', ''), 'Nigeria'),
    nullif(meta->>'state', ''),
    nullif(meta->>'city', ''),
    nullif(meta->>'institution', ''),
    case when jsonb_typeof(meta->'skills') = 'array'
      then (select array_agg(v) from jsonb_array_elements_text(meta->'skills') as v)
      else '{}'::text[] end,
    case when jsonb_typeof(meta->'interests') = 'array'
      then (select array_agg(v) from jsonb_array_elements_text(meta->'interests') as v)
      else '{}'::text[] end
  );

  if nullif(meta->>'phone', '') is not null then
    insert into public.profile_private (profile_id, phone)
    values (new.id, meta->>'phone');
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
