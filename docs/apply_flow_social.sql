-- Run this once in the Supabase SQL editor for project puielauovddatgqvgxdy.
-- It is the same SQL as supabase/migrations/20261215200000_pitch_likes_and_follows.sql.
-- Safe to run again: tables use IF NOT EXISTS and policies are dropped first.

-- Flow Mode likes and person follows.
-- Users manage only their own rows. Counts are public aggregates, not a list of who.
-- House demo creator ids are not auth users, so following_id is not a foreign key.

create table if not exists public.pitch_likes (
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (pitch_id, user_id)
);

create index if not exists pitch_likes_user_idx on public.pitch_likes (user_id);

create table if not exists public.follows (
  follower_id uuid not null,
  following_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create index if not exists follows_following_idx on public.follows (following_id);

alter table public.pitch_likes enable row level security;
alter table public.follows enable row level security;

grant select, insert, delete on public.pitch_likes to authenticated;
grant select, insert, delete on public.follows to authenticated;

drop policy if exists pitch_likes_select_own on public.pitch_likes;
create policy pitch_likes_select_own on public.pitch_likes
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists pitch_likes_insert_own on public.pitch_likes;
create policy pitch_likes_insert_own on public.pitch_likes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists pitch_likes_delete_own on public.pitch_likes;
create policy pitch_likes_delete_own on public.pitch_likes
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists follows_select_own on public.follows;
create policy follows_select_own on public.follows
  for select to authenticated
  using (follower_id = (select auth.uid()));

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert to authenticated
  with check (follower_id = (select auth.uid()));

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete to authenticated
  using (follower_id = (select auth.uid()));

create or replace function public.pitch_like_counts(p_ids uuid[])
returns table (pitch_id uuid, like_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select l.pitch_id, count(*)::bigint
  from public.pitch_likes l
  where l.pitch_id = any(p_ids)
  group by l.pitch_id;
$$;

create or replace function public.follow_counts(p_ids uuid[])
returns table (user_id uuid, follower_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select f.following_id as user_id, count(*)::bigint
  from public.follows f
  where f.following_id = any(p_ids)
  group by f.following_id;
$$;

revoke all on function public.pitch_like_counts(uuid[]) from public;
revoke all on function public.follow_counts(uuid[]) from public;
grant execute on function public.pitch_like_counts(uuid[]) to anon, authenticated;
grant execute on function public.follow_counts(uuid[]) to anon, authenticated;
