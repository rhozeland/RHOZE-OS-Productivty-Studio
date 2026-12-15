-- Run this once in the Supabase SQL editor for project puielauovddatgqvgxdy.
-- Same statements as supabase/migrations/20261215210000_backing_types.sql.
-- It does not set a Cozal goal, reward price, or sponsorship package.
-- Those wait for the tour sheet.

-- Ooak leaves the house pitches. Children go first, then the pitch row.
delete from public.agreement_acceptances
where pledge_id in (
  select id from public.pledges
  where pitch_id in (select id from public.pitches where slug ilike '%ooak%')
);

delete from public.completion_receipts
where pitch_id in (select id from public.pitches where slug ilike '%ooak%')
   or milestone_id in (
     select id from public.pitch_milestones
     where pitch_id in (select id from public.pitches where slug ilike '%ooak%')
   );

delete from public.pitch_milestones
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

delete from public.pledges
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

delete from public.pitch_updates
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

delete from public.saved_pitches
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

delete from public.pitch_members
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

delete from public.pitch_follows
where pitch_id in (select id from public.pitches where slug ilike '%ooak%');

do $$
begin
  if to_regclass('public.pitch_likes') is not null then
    delete from public.pitch_likes
    where pitch_id in (select id from public.pitches where slug ilike '%ooak%');
  end if;
end $$;

delete from public.pitches where slug ilike '%ooak%';

-- Cozal copy, goal, rewards, phases, and packages are in docs/seed_house_pitches.sql.
-- This file only opens investor interest. It does not change the goal or pledged total.

alter table public.pitches
  add column if not exists investor_interest boolean not null default false;

update public.pitches
set investor_interest = true
where slug ilike '%cozal%';

insert into public.agreement_versions (version, body_md, body_sha256)
values (
  'sponsorship v1',
  $agree$A sponsorship is a request, not a payment.

Deliverables are agreed in writing.

Nothing is owed until both sides accept.

This is not equity.$agree$,
  encode(extensions.digest(convert_to($agree$A sponsorship is a request, not a payment.

Deliverables are agreed in writing.

Nothing is owed until both sides accept.

This is not equity.$agree$, 'UTF8'), 'sha256'), 'hex')
)
on conflict (version) do nothing;

create table if not exists public.sponsorship_packages (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  amount_cad numeric(12,2) not null check (amount_cad > 0),
  deliverables jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(deliverables) = 'array')
);

create index if not exists sponsorship_packages_pitch_idx
  on public.sponsorship_packages (pitch_id, sort_order);

create table if not exists public.sponsorship_requests (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  package_id uuid references public.sponsorship_packages (id) on delete set null,
  user_id uuid not null,
  company_name text not null check (char_length(btrim(company_name)) > 0),
  contact_email text not null check (position('@' in contact_email) > 1),
  note text not null default '',
  status text not null default 'requested' check (status in ('requested', 'accepted', 'declined')),
  agreement_version text not null references public.agreement_versions (version),
  agreement_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists sponsorship_requests_pitch_idx
  on public.sponsorship_requests (pitch_id, created_at desc);
create index if not exists sponsorship_requests_user_idx
  on public.sponsorship_requests (user_id);

create table if not exists public.investor_interest (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) > 0),
  email text not null check (position('@' in email) > 1),
  amount_range text not null check (char_length(btrim(amount_range)) > 0),
  accredited text not null check (accredited in ('yes', 'no', 'not_sure')),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists investor_interest_pitch_idx
  on public.investor_interest (pitch_id, created_at desc);
create index if not exists investor_interest_user_idx
  on public.investor_interest (user_id);

alter table public.sponsorship_packages enable row level security;
alter table public.sponsorship_requests enable row level security;
alter table public.investor_interest enable row level security;

grant select on public.sponsorship_packages to anon, authenticated;
grant select, insert, update, delete on public.sponsorship_packages to authenticated;
grant select, insert, update on public.sponsorship_requests to authenticated;
grant select, insert, update on public.investor_interest to authenticated;

drop policy if exists packages_public_read on public.sponsorship_packages;
create policy packages_public_read on public.sponsorship_packages
  for select to anon, authenticated
  using (true);

drop policy if exists packages_creator_insert on public.sponsorship_packages;
create policy packages_creator_insert on public.sponsorship_packages
  for insert to authenticated
  with check (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists packages_creator_update on public.sponsorship_packages;
create policy packages_creator_update on public.sponsorship_packages
  for update to authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists packages_creator_delete on public.sponsorship_packages;
create policy packages_creator_delete on public.sponsorship_packages
  for delete to authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists requests_read on public.sponsorship_requests;
create policy requests_read on public.sponsorship_requests
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists requests_insert_own on public.sponsorship_requests;
create policy requests_insert_own on public.sponsorship_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'requested'
  );

drop policy if exists requests_creator_update on public.sponsorship_requests;
create policy requests_creator_update on public.sponsorship_requests
  for update to authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists interest_read on public.investor_interest;
create policy interest_read on public.investor_interest
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists interest_insert_own on public.investor_interest;
create policy interest_insert_own on public.investor_interest
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists interest_creator_update on public.investor_interest;
create policy interest_creator_update on public.investor_interest
  for update to authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );
