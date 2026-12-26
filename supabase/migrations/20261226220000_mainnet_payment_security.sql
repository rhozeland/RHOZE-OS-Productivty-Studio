-- Mainnet payment security.
-- Lift DevNet-only locks, bind each USDC signature to one pledge, and stop
-- signed-in backers from writing settlement columns. Square checkout is unchanged.
-- Safe to run more than once.

-- Phase 2 writes pledges.cluster as 'devnet' or 'mainnet-beta'.
-- Pass rows write network as 'devnet' or 'mainnet'. Both spellings stay legal.

-- Drop every pledges check that still names cluster, then add the open list.
do $$
declare
  cname text;
begin
  if to_regclass('public.pledges') is null then
    return;
  end if;
  for cname in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.pledges'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%cluster%'
  loop
    execute format('alter table public.pledges drop constraint %I', cname);
  end loop;
end $$;

alter table public.pledges
  drop constraint if exists pledges_cluster_check;

alter table public.pledges
  add constraint pledges_cluster_check
  check (cluster is null or cluster in ('devnet', 'mainnet', 'mainnet-beta'));

-- One Solana signature can settle only one pledge.
create unique index if not exists pledges_tx_signature_idx
  on public.pledges (tx_signature) where tx_signature is not null;

-- Live Backer Pass rows were created with CHECK (network = 'devnet').
do $$
declare
  cname text;
begin
  if to_regclass('public.backer_passes') is null then
    return;
  end if;
  for cname in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.backer_passes'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%network%'
  loop
    execute format('alter table public.backer_passes drop constraint %I', cname);
  end loop;
end $$;

do $$
begin
  if to_regclass('public.backer_passes') is null then
    return;
  end if;
  alter table public.backer_passes
    drop constraint if exists backer_passes_network_check;
  alter table public.backer_passes
    add constraint backer_passes_network_check
    check (network in ('devnet', 'mainnet', 'mainnet-beta'));
end $$;

-- Lets the closer and the settlement functions change status. Browser updates cannot
-- rewrite payment columns. Mainnet cluster strings are allowed.
create or replace function public.pitch_guard_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name = 'pitches' then
    if new.status in ('funded', 'missed')
      and (tg_op = 'INSERT' or old.status is distinct from new.status)
      and current_setting('rhoze.closing_pitches', true) is distinct from '1'
    then
      raise exception 'Funded and missed are set when the deadline closes';
    end if;
    if new.status = 'live' and new.published_at is null then
      new.published_at = now();
    end if;
    new.updated_at = now();
  elsif tg_table_name = 'pitch_milestones' then
    if new.status = 'verified'
      and (tg_op = 'INSERT' or old.status is distinct from 'verified')
      and current_setting('rhoze.verifying', true) is distinct from '1'
    then
      raise exception 'Verification goes through verify_pitch_milestone';
    end if;
  elsif tg_table_name = 'pledges' then
    -- Signed-in browsers cannot write settlement fields. Service role has no auth.uid().
    -- The hourly closer sets rhoze.closing_pitches so a missed goal can mark refunds.
    if tg_op = 'UPDATE'
      and (select auth.uid()) is not null
      and current_setting('rhoze.closing_pitches', true) is distinct from '1'
    then
      if new.amount_cad is distinct from old.amount_cad
        or new.charged_cad is distinct from old.charged_cad
        or new.points_applied is distinct from old.points_applied
        or new.pitch_id is distinct from old.pitch_id
        or new.backer_id is distinct from old.backer_id
        or new.status is distinct from old.status
        or new.agreement_version is distinct from old.agreement_version
        or new.agreement_accepted_at is distinct from old.agreement_accepted_at
        or new.tx_signature is distinct from old.tx_signature
        or new.cluster is distinct from old.cluster
        or new.cad_sol_rate is distinct from old.cad_sol_rate
        or new.rate_at is distinct from old.rate_at
        or new.square_order_id is distinct from old.square_order_id
        or new.square_payment_id is distinct from old.square_payment_id
        or new.square_checkout_id is distinct from old.square_checkout_id
      then
        raise exception 'Payment fields can only be written by settlement';
      end if;
    end if;
    if new.cluster is not null
      and new.cluster not in ('devnet', 'mainnet', 'mainnet-beta')
    then
      raise exception 'Pledge cluster must be devnet or mainnet';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists pledges_guard on public.pledges;
create trigger pledges_guard
  before insert or update on public.pledges
  for each row execute function public.pitch_guard_status();
