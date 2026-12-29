-- Season 2 tables stay inert while SEASON2_ENABLED is false.
-- No public read is granted until Season 2 is approved.

create table if not exists public.community_roles (
  user_id uuid not null,
  role text not null check (role in ('moderator', 'clip_maker', 'lore_writer', 'playtester')),
  public_credit boolean not null default false,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.community_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null,
  url text,
  note text,
  status text not null default 'received',
  reviewed_by uuid,
  reviewed_at timestamptz
);

create table if not exists public.community_participation_points (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  submission_id uuid references public.community_submissions (id),
  points integer not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.community_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz,
  place text,
  url text,
  open_to_all boolean not null default true check (open_to_all)
);

create table if not exists public.community_transparency_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('wallet', 'lock', 'fees_received', 'fees_used', 'payout')),
  label text not null,
  url text,
  happened_at timestamptz,
  approved_by uuid
);

alter table public.community_roles enable row level security;
alter table public.community_submissions enable row level security;
alter table public.community_participation_points enable row level security;
alter table public.community_events enable row level security;
alter table public.community_transparency_entries enable row level security;

-- Admin only until Season 2 is approved.
drop policy if exists "admin community roles" on public.community_roles;
create policy "admin community roles" on public.community_roles
  for all to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
