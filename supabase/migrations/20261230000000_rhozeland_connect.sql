-- Link a rhozeland.com account to Rhoze and store imported pitches, files and points.
-- Writes go through the service role. People can read their own rows.

create table if not exists public.rhozeland_account_links (
  user_id uuid primary key,
  rhozeland_user_id text not null,
  email text not null,
  display_name text,
  socials jsonb not null default '{}'::jsonb,
  linked_at timestamptz not null default now(),
  unique (rhozeland_user_id)
);

create table if not exists public.rhozeland_points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  points integer not null default 0,
  kind text,
  reference text,
  created_at timestamptz not null default now()
);

create table if not exists public.rhozeland_handoff_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  pitch_id uuid references public.pitches (id) on delete set null,
  source_ref text not null,
  token_jti text,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  unique (source_ref)
);

create table if not exists public.pitch_import_files (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null,
  source_id text,
  name text not null,
  kind text,
  size_bytes bigint,
  storage_path text,
  status text not null default 'listed',
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.pitches add column if not exists rhozeland_handoff_id text unique;
alter table public.pitches add column if not exists imported_from text;

alter table public.rhozeland_account_links enable row level security;
alter table public.rhozeland_points_ledger enable row level security;
alter table public.rhozeland_handoff_imports enable row level security;
alter table public.pitch_import_files enable row level security;

drop policy if exists "read own rhozeland link" on public.rhozeland_account_links;
create policy "read own rhozeland link" on public.rhozeland_account_links
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "read own rhozeland points" on public.rhozeland_points_ledger;
create policy "read own rhozeland points" on public.rhozeland_points_ledger
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "read own handoff imports" on public.rhozeland_handoff_imports;
create policy "read own handoff imports" on public.rhozeland_handoff_imports
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "read own import files" on public.pitch_import_files;
create policy "read own import files" on public.pitch_import_files
  for select to authenticated using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('rhozeland-imports', 'rhozeland-imports', false)
on conflict (id) do nothing;
