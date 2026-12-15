-- Lawyer-editable raise terms, and a signed investment commitment.
-- Safe to run more than once. Not a drizzle migration.

alter table public.pitches
  add column if not exists raise_config jsonb not null default '{}'::jsonb;

create table if not exists public.pitch_investments (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null,
  signer_name text not null,
  signer_email text not null,
  path text not null,
  eligibility text not null,
  instrument text not null,
  amount_cad numeric(12,2),
  cap_cad numeric(12,2),
  discount_percent numeric(5,2),
  acknowledgement_version text not null,
  signature_name text not null,
  signed_at timestamptz not null default now(),
  status text not null default 'commitment'
);

alter table public.pitch_investments enable row level security;

drop policy if exists investments_own_insert on public.pitch_investments;
create policy investments_own_insert on public.pitch_investments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists investments_read on public.pitch_investments;
create policy investments_read on public.pitch_investments
  for select to authenticated
  using (user_id = auth.uid() or public.can_edit_pitch(pitch_id));

grant select, insert on public.pitch_investments to authenticated;
