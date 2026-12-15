-- Run this in the Supabase SQL editor for puielauovddatgqvgxdy.
-- Read the notice line for Michael user id. Do not invent one.
-- Project team roles, a saved token mint, and points credit on a pledge.
-- Safe to run more than once.
-- Michael's login is looked up. It is not hardcoded.

alter table public.pitches
  add column if not exists token_mint text;

alter table public.pledges
  add column if not exists points_applied integer not null default 0,
  add column if not exists charged_cad numeric(12,2);

update public.pitch_members
set role = 'owner'
where lower(role) in ('creative house', 'owner');

create or replace function public.can_manage_pitch(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.pitches
    where id = target and creator_id = auth.uid()
  )
  or exists (
    select 1 from public.pitch_members
    where pitch_id = target
      and user_id = auth.uid()
      and role in ('owner', 'manager')
  );
$$;

create or replace function public.can_edit_pitch(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_manage_pitch(target)
  or exists (
    select 1 from public.pitch_members
    where pitch_id = target
      and user_id = auth.uid()
      and role = 'editor'
  );
$$;

drop policy if exists pitches_member_update on public.pitches;
create policy pitches_member_update on public.pitches
  for update to authenticated
  using (public.can_edit_pitch(id))
  with check (public.can_edit_pitch(id));

drop policy if exists members_manager_write on public.pitch_members;
create policy members_manager_write on public.pitch_members
  for all to authenticated
  using (public.can_manage_pitch(pitch_id))
  with check (public.can_manage_pitch(pitch_id));

do $$
declare
  michael uuid;
  rhoze uuid;
  owner uuid;
  house_slugs text[] := array[
    'cozal-live-run',
    'fus-freestyles-season-2',
    'rhozeland-house',
    'server-incognito',
    'solstalgia-mall'
  ];
begin
  select id into michael
  from auth.users
  where lower(email) in ('indolestic@rhozeland.com', 'collab@rhozeland.com')
  order by case lower(email) when 'indolestic@rhozeland.com' then 0 else 1 end
  limit 1;

  select p.user_id into rhoze
  from public.profiles p
  where p.display_name ilike 'rhozeland'
  limit 1;

  owner := coalesce(rhoze, michael);

  if michael is null then
    raise notice 'Michael user id was not found for indolestic@rhozeland.com or collab@rhozeland.com';
  else
    raise notice 'Michael user id: %', michael;
  end if;

  if owner is null then
    raise notice 'No Rhozeland profile and no Michael login. Owner rows were not linked to an account.';
    return;
  end if;

  update public.pitches
  set creator_id = owner
  where slug = any(house_slugs);

  update public.pitch_members
  set user_id = owner, role = 'owner', display_name = 'Rhozeland'
  where pitch_id in (select id from public.pitches where slug = any(house_slugs))
    and role = 'owner';

  insert into public.pitch_members (pitch_id, user_id, display_name, role, split_percent)
  select p.id, owner, 'Rhozeland', 'owner', 100
  from public.pitches p
  where p.slug = any(house_slugs)
    and not exists (
      select 1 from public.pitch_members m
      where m.pitch_id = p.id and m.role = 'owner'
    );

  if michael is not null and michael is distinct from owner then
    insert into public.pitch_members (pitch_id, user_id, email, display_name, role, split_percent)
    select p.id, michael, 'indolestic@rhozeland.com', 'Michael', 'manager', 0
    from public.pitches p
    where p.slug = any(house_slugs)
      and not exists (
        select 1 from public.pitch_members m
        where m.pitch_id = p.id and m.user_id = michael
      );
  end if;
end $$;

update public.pitches set token_mint = '7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump', tokenize_interest = true
where slug = 'rhozeland-house' and token_mint is null;

update public.pitches set token_mint = 'BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump', tokenize_interest = true
where slug = 'solstalgia-mall' and token_mint is null;

update public.pitches set token_mint = 'FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump', tokenize_interest = true
where slug = 'server-incognito' and token_mint is null;
