-- Phase 2: Backer Pass rows can belong to a pitch pledge (Square or USDC),
-- not only a DevNet backing. Square checkout itself is unchanged.

alter table public.backer_passes
  alter column backing_id drop not null,
  alter column wallet drop not null,
  alter column tier_id drop not null;

alter table public.backer_passes
  add column if not exists pledge_id uuid references public.pledges(id),
  add column if not exists pitch_id uuid references public.pitches(id);

-- Pitch ids are not always project ids. Drop the projects FK so a Cozal pass can save.
alter table public.backer_passes
  drop constraint if exists backer_passes_project_id_fkey;

create unique index if not exists backer_passes_pledge_idx
  on public.backer_passes (pledge_id) where pledge_id is not null;

create index if not exists backer_passes_pitch_backer_idx
  on public.backer_passes (pitch_id, backer_id) where status = 'issued';

-- Unique tx signatures on pledges so one USDC transfer cannot pay two pledges.
create unique index if not exists pledges_tx_signature_idx
  on public.pledges (tx_signature) where tx_signature is not null;
