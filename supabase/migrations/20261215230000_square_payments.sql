-- Square payments for fan pledges and brand invoices.
-- Run once in the Supabase SQL editor for project puielauovddatgqvgxdy.
-- Public totals count only paid pledges. This file does not charge a card.

alter table public.pledges
  add column if not exists square_order_id text,
  add column if not exists square_payment_id text,
  add column if not exists square_checkout_id text;

alter table public.sponsorship_requests
  add column if not exists square_invoice_id text,
  add column if not exists square_order_id text;

create unique index if not exists pledges_square_order_idx
  on public.pledges (square_order_id) where square_order_id is not null;

do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  where con.conrelid = 'public.pledges'::regclass
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%pledged%';
  if cname is not null then
    execute format('alter table public.pledges drop constraint %I', cname);
  end if;
end $$;

alter table public.pledges
  drop constraint if exists pledges_status_check;

alter table public.pledges
  add constraint pledges_status_check
  check (status in ('pledged', 'cancelled', 'refund_due', 'fulfilled', 'pending', 'paid', 'refunded'));

-- One copy of the words, so the stored hash cannot drift from the body.
do $$
declare
  body text := $agree$Your card is charged when you back this project.

If the project does not reach its goal by the deadline, you get a full refund to your card.

Funds are released to the creator milestone by milestone.

Rewards are as described on the pitch.

This is not equity and it is not a security.$agree$;
begin
  insert into public.agreement_versions (version, body_md, body_sha256)
  values (
    'v2',
    body,
    encode(extensions.digest(convert_to(body, 'UTF8'), 'sha256'), 'hex')
  )
  on conflict (version) do nothing;
end $$;

-- Public bars count paid pledges only.
create or replace function public.pitch_progress_rows()
returns table (
  pitch_id uuid,
  total_pledged numeric,
  backer_count bigint,
  percent numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(sum(pl.amount_cad) filter (where pl.status = 'paid'), 0),
    count(distinct pl.backer_id) filter (where pl.status = 'paid'),
    case
      when p.goal_cad > 0 then least(
        100,
        coalesce(sum(pl.amount_cad) filter (where pl.status = 'paid'), 0) / p.goal_cad * 100
      )
      else 0
    end
  from public.pitches p
  left join public.pledges pl on pl.pitch_id = p.id
  where p.status in ('live', 'funded', 'missed')
  group by p.id, p.goal_cad;
$$;

-- A missed goal is decided from paid money. Refunds are a separate admin step.
create or replace function public.close_due_pitches()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  closed_count integer := 0;
  pitch record;
  total numeric;
begin
  perform set_config('rhoze.closing_pitches', '1', true);
  for pitch in
    select id, goal_cad
    from public.pitches
    where status = 'live' and deadline <= now()
    for update
  loop
    select coalesce(sum(amount_cad), 0)
      into total
    from public.pledges
    where pitch_id = pitch.id
      and status = 'paid';

    if total >= pitch.goal_cad then
      update public.pitches set status = 'funded' where id = pitch.id;
    else
      update public.pitches set status = 'missed' where id = pitch.id;
    end if;
    closed_count := closed_count + 1;
  end loop;
  return closed_count;
end;
$$;
