-- Rhozeland is the seller only on pitches an admin turns on.
-- Cozal Live Run is the pilot. Other pitches stay browse and follow only.
-- USDC refunds are recorded to the paying wallet. An admin marks them sent.
-- New pledges accept agreement v3.

alter table public.pitches
  add column if not exists rhozeland_seller boolean not null default false;

update public.pitches
set rhozeland_seller = true
where slug = 'cozal-live-run';

-- Creators cannot flip the seller flag. An admin uses set_pitch_seller.
create or replace function public.guard_pitch_seller()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.rhozeland_seller is true
    and not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only an admin can mark Rhozeland as the seller';
  end if;
  if tg_op = 'UPDATE'
    and new.rhozeland_seller is distinct from old.rhozeland_seller
    and current_setting('rhoze.seller_admin', true) is distinct from '1' then
    raise exception 'Only an admin can change who sells this pitch';
  end if;
  return new;
end;
$$;

drop trigger if exists pitches_seller_guard on public.pitches;
create trigger pitches_seller_guard
  before insert or update on public.pitches
  for each row execute function public.guard_pitch_seller();

create or replace function public.set_pitch_seller(p_pitch_id uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only an admin can change who sells this pitch';
  end if;
  perform set_config('rhoze.seller_admin', '1', true);
  update public.pitches
  set rhozeland_seller = p_enabled
  where id = p_pitch_id;
  return p_enabled;
end;
$$;

revoke all on function public.set_pitch_seller(uuid, boolean) from public;
grant execute on function public.set_pitch_seller(uuid, boolean) to authenticated;

alter table public.pledges
  add column if not exists payer_wallet text,
  add column if not exists usdc_received numeric;

-- Signed-in browsers still cannot write settlement fields, including the new ones.
-- The existing pledges guard already blocks status and tx_signature writes.

create table if not exists public.usdc_refunds (
  id uuid primary key default gen_random_uuid(),
  pledge_id uuid not null unique references public.pledges (id),
  pitch_id uuid not null references public.pitches (id),
  payer_wallet text not null,
  amount_cad numeric not null,
  usdc_received numeric,
  status text not null default 'owed' check (status in ('owed', 'sent')),
  tx_signature text,
  sent_at timestamptz,
  sent_by uuid,
  created_at timestamptz not null default now()
);

alter table public.usdc_refunds enable row level security;

drop policy if exists usdc_refunds_admin_read on public.usdc_refunds;
create policy usdc_refunds_admin_read on public.usdc_refunds
  for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

drop policy if exists usdc_refunds_backer_read on public.usdc_refunds;
create policy usdc_refunds_backer_read on public.usdc_refunds
  for select to authenticated
  using (
    exists (
      select 1 from public.pledges
      where pledges.id = usdc_refunds.pledge_id
        and pledges.backer_id = auth.uid()
    )
  );

grant select on public.usdc_refunds to authenticated;

create or replace function public.mark_usdc_refund_sent(p_refund_id uuid, p_signature text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only an admin can mark a USDC refund sent';
  end if;
  if p_signature is null or length(trim(p_signature)) < 32 then
    raise exception 'Store the Solana transaction signature';
  end if;
  update public.usdc_refunds
  set status = 'sent',
      tx_signature = trim(p_signature),
      sent_at = now(),
      sent_by = auth.uid()
  where id = p_refund_id
    and status = 'owed';
  -- The pledges guard lets a settlement write through when this flag is set.
  perform set_config('rhoze.closing_pitches', '1', true);
  update public.pledges
  set status = 'refunded'
  where id = (select pledge_id from public.usdc_refunds where id = p_refund_id);
end;
$$;

revoke all on function public.mark_usdc_refund_sent(uuid, text) from public;
grant execute on function public.mark_usdc_refund_sent(uuid, text) to authenticated;

create table if not exists public.coin_interest (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  created_at timestamptz not null default now(),
  unique (email)
);

alter table public.coin_interest enable row level security;

drop policy if exists coin_interest_insert on public.coin_interest;
create policy coin_interest_insert on public.coin_interest
  for insert to anon, authenticated
  with check (email ~* '^[^@]+@[^@]+\.[^@]+$');

grant insert on public.coin_interest to anon, authenticated;

do $$
declare
  body text := $agree$Rhozeland Manifesto Design Inc. is the seller. You pay Rhozeland in Canadian dollars.

The price on the pitch is the total you pay. Where HST applies, it is included in that price. The reward prices do not go up at checkout.

You can pay by card through Square, or with USDC on Solana. A USDC payment uses a live quote from Canadian dollars. The wallet that sends the USDC pays the Solana network fee. Rhozeland does not add a separate platform fee on this pledge.

Your card is charged, or your USDC is sent, when you back this project.

If the project does not reach its goal by the deadline, you get a full refund. A card refund goes back to the same card. A USDC refund is owed to the wallet that paid. Rhozeland records that refund until it is sent, and stores the Solana transaction signature when it is sent.

If the goal is met, Rhozeland keeps the payment as the seller and pays the artist under Rhozeland's own agreement with that artist.

Rewards are as described on the pitch. A digital reward is delivered in the app or to the email on your account. If a session date is posted, the reward is delivered on that date, or within 30 days after it if the date moves. If no date is posted yet, Rhozeland will post the date before the session.

Backing gives you the listed reward only. It does not give ownership, equity, a revenue share, or any copyright in the music, film, or artwork.

These terms are governed by the laws of Ontario and the federal laws of Canada that apply there.

This is not a security.$agree$;
begin
  insert into public.agreement_versions (version, body_md, body_sha256)
  values (
    'v3',
    body,
    encode(extensions.digest(convert_to(body, 'UTF8'), 'sha256'), 'hex')
  )
  on conflict (version) do update
    set body_md = excluded.body_md,
        body_sha256 = excluded.body_sha256;
end $$;
