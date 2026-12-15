-- Pitch Room backend.
-- Pledges record a commitment. No payment processor and no money movement.
-- rhozeland.com uses a different Supabase project, so accounts link by a
-- signed handoff instead of a shared login. See docs/ACCOUNTS_AND_HANDOFF.md.

-- Where a RhozeOS profile came from. Auth is not shared with rhozeland.com.
alter table public.profiles
  add column if not exists origin text not null default 'rhozeos';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_origin_check'
  ) then
    alter table public.profiles
      add constraint profiles_origin_check
      check (origin in ('rhozeos', 'rhozeland'));
  end if;
end $$;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.agreement_versions (
  version text primary key,
  body_md text not null,
  -- SHA-256 hex of the UTF-8 body. Stored with the acceptance so the words cannot drift.
  body_sha256 text not null,
  published_at timestamptz not null default now()
);

-- Plain-language backer agreement. A pledge is a commitment, not a purchase.
insert into public.agreement_versions (version, body_md, body_sha256)
values (
  'v1',
  $agree$A pledge is a commitment, not a purchase.

Nothing is owed unless the goal is met.

If the goal is missed, or the project is abandoned, the pledge is marked for a refund. RhozeOS does not move money and does not run a payment processor.

This pledge is not equity and it is not a security.

Optional tokens are not investments.$agree$,
  encode(extensions.digest(convert_to($agree$A pledge is a commitment, not a purchase.

Nothing is owed unless the goal is met.

If the goal is missed, or the project is abandoned, the pledge is marked for a refund. RhozeOS does not move money and does not run a payment processor.

This pledge is not equity and it is not a security.

Optional tokens are not investments.$agree$, 'UTF8'), 'sha256'), 'hex')
)
on conflict (version) do nothing;

create table if not exists public.pitches (
  id uuid primary key default gen_random_uuid(),
  -- Not a foreign key: house demos exist before any auth user.
  creator_id uuid not null,
  slug text not null unique,
  title text not null,
  summary text not null default '',
  cover text,
  goal_cad numeric(12,2) not null check (goal_cad > 0),
  deadline timestamptz not null,
  rewards jsonb not null default '[]'::jsonb,
  tokenize_interest boolean not null default false,
  story text,
  cultural_context text,
  contribution text,
  status text not null default 'draft'
    check (status in ('draft', 'live', 'funded', 'missed', 'cancelled')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(rewards) = 'array')
);

create index if not exists pitches_creator_idx on public.pitches (creator_id);
create index if not exists pitches_public_idx on public.pitches (status, published_at desc);
create index if not exists pitches_due_idx on public.pitches (deadline) where status = 'live';

create table if not exists public.pledges (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  backer_id uuid not null,
  amount_cad numeric(12,2) not null check (amount_cad > 0),
  reward_tier text,
  status text not null default 'pledged'
    check (status in ('pledged', 'cancelled', 'refund_due', 'fulfilled')),
  agreement_version text not null references public.agreement_versions (version),
  agreement_accepted_at timestamptz not null,
  -- CAD per SOL from CoinGecko. Null when the rate was missing. Never zero.
  cad_sol_rate numeric(18,8),
  rate_at timestamptz,
  tx_signature text,
  cluster text,
  created_at timestamptz not null default now(),
  check (cad_sol_rate is null or cad_sol_rate > 0),
  check (cluster is null or cluster = 'devnet'),
  check ((cad_sol_rate is null) = (rate_at is null))
);

create index if not exists pledges_pitch_idx on public.pledges (pitch_id);
create index if not exists pledges_backer_idx on public.pledges (backer_id);

create table if not exists public.pitch_updates (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  creator_id uuid not null,
  body text not null check (char_length(btrim(body)) > 0),
  audience text not null default 'public' check (audience in ('public', 'backers', 'holders')),
  created_at timestamptz not null default now()
);

create index if not exists pitch_updates_pitch_idx on public.pitch_updates (pitch_id, created_at desc);

create table if not exists public.saved_pitches (
  user_id uuid not null,
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, pitch_id)
);

create table if not exists public.pitch_milestones (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  phase text not null check (char_length(btrim(phase)) > 0),
  title text not null check (char_length(btrim(title)) > 0),
  target_date date,
  amount_cad numeric(12,2),
  percent_of_goal numeric(5,2),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'delivered', 'verified')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (amount_cad is null or amount_cad >= 0),
  check (percent_of_goal is null or (percent_of_goal >= 0 and percent_of_goal <= 100))
);

create index if not exists pitch_milestones_pitch_idx
  on public.pitch_milestones (pitch_id, sort_order);

create table if not exists public.pitch_members (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid,
  email text,
  display_name text not null,
  role text not null,
  split_percent numeric(5,2) not null default 0
    check (split_percent >= 0 and split_percent <= 100),
  created_at timestamptz not null default now()
);

create index if not exists pitch_members_pitch_idx on public.pitch_members (pitch_id);

create table if not exists public.completion_receipts (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  milestone_id uuid not null unique references public.pitch_milestones (id) on delete cascade,
  proof text not null,
  verified_by uuid not null,
  verified_at timestamptz not null default now(),
  amount_cad numeric(12,2) not null check (amount_cad >= 0),
  cad_sol_rate numeric(18,8),
  rate_at timestamptz,
  check (cad_sol_rate is null or cad_sol_rate > 0),
  check ((cad_sol_rate is null) = (rate_at is null))
);

-- One RhozeOS user linked to one rhozeland.com user. See docs/ACCOUNTS_AND_HANDOFF.md.
create table if not exists public.account_links (
  rhozeos_user_id uuid primary key,
  rhozeland_user_id text not null unique,
  email text not null,
  linked_at timestamptz not null default now(),
  last_handoff_at timestamptz
);

-- A handoff id can import once.
create table if not exists public.handoff_uses (
  handoff_id uuid primary key,
  pitch_id uuid references public.pitches (id) on delete set null,
  rhozeos_user_id uuid,
  used_at timestamptz not null default now()
);

-- The words the backer accepted, pinned by version, hash, and time.
create table if not exists public.agreement_acceptances (
  id uuid primary key default gen_random_uuid(),
  pledge_id uuid not null unique references public.pledges (id) on delete cascade,
  user_id uuid not null,
  agreement_version text not null references public.agreement_versions (version),
  body_sha256 text not null,
  accepted_at timestamptz not null default now()
);

create table if not exists public.pitch_follows (
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (pitch_id, user_id)
);

-- Extend the existing handoff row instead of a second import table.
alter table public.distribution_handoffs
  add column if not exists source text not null default 'rhozeland',
  add column if not exists external_project_id text,
  add column if not exists source_url text,
  add column if not exists team jsonb not null default '[]'::jsonb,
  add column if not exists roadmap jsonb not null default '[]'::jsonb,
  add column if not exists pitch_id uuid,
  add column if not exists imported_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'distribution_handoffs_pitch_id_fkey'
  ) then
    alter table public.distribution_handoffs
      add constraint distribution_handoffs_pitch_id_fkey
      foreign key (pitch_id) references public.pitches (id) on delete set null;
  end if;
end $$;

create unique index if not exists distribution_handoffs_external_idx
  on public.distribution_handoffs (external_project_id)
  where external_project_id is not null;

-- Lets the closer and the verifier change status. API updates cannot.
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
    if tg_op = 'UPDATE'
      and (select auth.uid()) is not null
      and (select auth.uid()) = old.backer_id
      and current_setting('rhoze.closing_pitches', true) is distinct from '1'
    then
      if new.amount_cad is distinct from old.amount_cad
        or new.pitch_id is distinct from old.pitch_id
        or new.backer_id is distinct from old.backer_id
        or new.status is distinct from old.status
        or new.agreement_version is distinct from old.agreement_version
        or new.agreement_accepted_at is distinct from old.agreement_accepted_at
      then
        raise exception 'Backers can only attach a DevNet receipt';
      end if;
    end if;
    if new.cluster is not null and new.cluster <> 'devnet' then
      raise exception 'Mainnet pledges are disabled';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists pitches_guard on public.pitches;
create trigger pitches_guard
  before insert or update on public.pitches
  for each row execute function public.pitch_guard_status();

drop trigger if exists pitch_milestones_guard on public.pitch_milestones;
create trigger pitch_milestones_guard
  before insert or update on public.pitch_milestones
  for each row execute function public.pitch_guard_status();

drop trigger if exists pledges_guard on public.pledges;
create trigger pledges_guard
  before insert or update on public.pledges
  for each row execute function public.pitch_guard_status();

-- Same rules as src/lib/pitch-status.ts. Counts pledged and fulfilled only.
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
      and status in ('pledged', 'fulfilled');

    if total >= pitch.goal_cad then
      update public.pitches set status = 'funded' where id = pitch.id;
    else
      update public.pitches set status = 'missed' where id = pitch.id;
      update public.pledges
        set status = 'refund_due'
        where pitch_id = pitch.id and status = 'pledged';
    end if;
    closed_count := closed_count + 1;
  end loop;
  return closed_count;
end;
$$;

-- Public totals only. Individual pledge rows stay behind RLS.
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
    coalesce(sum(pl.amount_cad) filter (where pl.status in ('pledged', 'fulfilled')), 0),
    count(distinct pl.backer_id) filter (where pl.status in ('pledged', 'fulfilled')),
    case
      when p.goal_cad > 0 then least(
        100,
        coalesce(sum(pl.amount_cad) filter (where pl.status in ('pledged', 'fulfilled')), 0) / p.goal_cad * 100
      )
      else 0
    end
  from public.pitches p
  left join public.pledges pl on pl.pitch_id = p.id
  where p.status in ('live', 'funded', 'missed')
  group by p.id, p.goal_cad;
$$;

drop view if exists public.pitch_progress;
create view public.pitch_progress
with (security_invoker = true) as
select * from public.pitch_progress_rows();

create or replace function public.find_auth_user_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select id
  from auth.users
  where lower(email) = lower(btrim(p_email))
  limit 1;
$$;

create or replace function public.link_rhozeland_account(
  p_user_id uuid,
  p_external_user_id text,
  p_email text,
  p_created boolean,
  p_display_name text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null or btrim(coalesce(p_email, '')) = '' then
    raise exception 'A verified email is required';
  end if;
  insert into public.account_links (rhozeos_user_id, rhozeland_user_id, email, last_handoff_at)
  values (p_user_id, btrim(p_external_user_id), lower(btrim(p_email)), now())
  on conflict (rhozeland_user_id)
  do update set rhozeos_user_id = excluded.rhozeos_user_id, email = excluded.email, last_handoff_at = now();

  if exists (select 1 from public.profiles where user_id = p_user_id) then
    update public.profiles
      set origin = case when p_created then 'rhozeland' else origin end,
          display_name = coalesce(display_name, nullif(btrim(p_display_name), ''))
      where user_id = p_user_id;
  else
    insert into public.profiles (user_id, display_name, origin)
    values (
      p_user_id,
      nullif(btrim(p_display_name), ''),
      case when p_created then 'rhozeland' else 'rhozeos' end
    );
  end if;
end;
$$;

create or replace function public.import_pitch_from_handoff(
  p_handoff_id uuid,
  p_creator_id uuid,
  p_roadmap jsonb,
  p_team jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  handoff public.distribution_handoffs%rowtype;
  new_id uuid;
  item jsonb;
  idx integer := 0;
  member jsonb;
  goal numeric;
  slug text;
begin
  if p_creator_id is null then
    raise exception 'A RhozeOS account is required to import a draft';
  end if;
  select * into handoff from public.distribution_handoffs where id = p_handoff_id;
  if not found then
    raise exception 'Handoff not found';
  end if;
  if handoff.pitch_id is not null then
    return handoff.pitch_id;
  end if;

  goal := coalesce(handoff.goal_cad, 1);
  if goal <= 0 then
    goal := 1;
  end if;
  slug := lower(regexp_replace(coalesce(handoff.slug, handoff.title), '[^a-zA-Z0-9]+', '-', 'g'));
  slug := trim(both '-' from slug);
  if slug = '' then
    slug := 'pitch';
  end if;
  slug := left(slug, 48) || '-' || left(replace(handoff.id::text, '-', ''), 8);

  insert into public.pitches (
    creator_id, slug, title, summary, cover, goal_cad, deadline, rewards,
    tokenize_interest, status, published_at
  )
  values (
    p_creator_id,
    slug,
    handoff.title,
    coalesce(handoff.pitch, ''),
    handoff.cover_url,
    goal,
    now() + interval '90 days',
    '[]'::jsonb,
    coalesce(handoff.tokenized, false),
    'draft',
    null
  )
  returning id into new_id;

  if jsonb_typeof(p_roadmap) = 'array' then
    for item in select * from jsonb_array_elements(p_roadmap)
    loop
      insert into public.pitch_milestones (
        pitch_id, phase, title, target_date, amount_cad, percent_of_goal, status, sort_order
      )
      values (
        new_id,
        coalesce(nullif(btrim(item->>'phase'), ''), 'Production'),
        coalesce(nullif(btrim(item->>'title'), ''), 'Milestone'),
        nullif(item->>'target_date', '')::date,
        nullif(item->>'amount_cad', '')::numeric,
        nullif(item->>'percent', '')::numeric,
        'planned',
        idx
      );
      idx := idx + 1;
    end loop;
  end if;

  if jsonb_typeof(p_team) = 'array' then
    for member in select * from jsonb_array_elements(p_team)
    loop
      if btrim(coalesce(member->>'display_name', member->>'name', '')) = '' then
        continue;
      end if;
      insert into public.pitch_members (pitch_id, email, display_name, role, split_percent)
      values (
        new_id,
        nullif(lower(btrim(coalesce(member->>'email', ''))), ''),
        btrim(coalesce(member->>'display_name', member->>'name')),
        coalesce(nullif(btrim(member->>'role'), ''), 'Collaborator'),
        coalesce(nullif(member->>'split_percent', '')::numeric, nullif(member->>'suggested_split_percent', '')::numeric, 0)
      );
    end loop;
  end if;

  update public.distribution_handoffs
    set pitch_id = new_id,
        imported_at = now(),
        roadmap = coalesce(p_roadmap, roadmap),
        team = coalesce(p_team, team),
        source = coalesce(source, 'rhozeland')
    where id = p_handoff_id;

  return new_id;
end;
$$;

create or replace function public.verify_pitch_milestone(
  p_milestone_id uuid,
  p_proof text,
  p_cad_sol_rate numeric,
  p_rate_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  milestone public.pitch_milestones%rowtype;
  pitch public.pitches%rowtype;
  caller uuid := auth.uid();
  amount numeric;
  receipt_id uuid;
  allowed boolean;
begin
  if caller is null then
    raise exception 'Sign in to verify a milestone';
  end if;
  if btrim(coalesce(p_proof, '')) = '' then
    raise exception 'Add a proof link or file';
  end if;
  if p_cad_sol_rate is not null and p_cad_sol_rate <= 0 then
    raise exception 'The CAD per SOL rate must be a positive number or empty';
  end if;
  if (p_cad_sol_rate is null) <> (p_rate_at is null) then
    raise exception 'A rate needs the time it was quoted';
  end if;

  select * into milestone from public.pitch_milestones where id = p_milestone_id;
  if not found then
    raise exception 'Milestone not found';
  end if;
  if milestone.status <> 'delivered' then
    raise exception 'The creator marks the milestone delivered before it can be verified';
  end if;
  select * into pitch from public.pitches where id = milestone.pitch_id;

  allowed := public.has_role(caller, 'admin'::public.app_role)
    or exists (
      select 1 from public.pledges
      where pitch_id = pitch.id
        and backer_id = caller
        and backer_id <> pitch.creator_id
        and status in ('pledged', 'fulfilled')
    );
  if not allowed then
    raise exception 'A Rhozeland admin or a backer verifies this milestone';
  end if;

  amount := coalesce(
    milestone.amount_cad,
    round(pitch.goal_cad * coalesce(milestone.percent_of_goal, 0) / 100, 2)
  );

  perform set_config('rhoze.verifying', '1', true);
  update public.pitch_milestones set status = 'verified' where id = milestone.id;

  insert into public.completion_receipts (
    pitch_id, milestone_id, proof, verified_by, amount_cad, cad_sol_rate, rate_at
  )
  values (
    pitch.id, milestone.id, btrim(p_proof), caller, amount, p_cad_sol_rate, p_rate_at
  )
  returning id into receipt_id;

  return receipt_id;
end;
$$;

-- One transaction: the pledge and the agreement acceptance (version, hash, time).
create or replace function public.record_pledge(
  p_pitch_id uuid,
  p_amount_cad numeric,
  p_reward_tier text,
  p_agreement_version text,
  p_accepted boolean,
  p_cad_sol_rate numeric,
  p_rate_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  pitch public.pitches%rowtype;
  template public.agreement_versions%rowtype;
  pledge_id uuid;
begin
  if caller is null then
    raise exception 'Sign in to record a pledge';
  end if;
  if p_accepted is distinct from true then
    raise exception 'Check I agree to record the pledge';
  end if;
  if p_amount_cad is null or p_amount_cad <= 0 then
    raise exception 'Enter an amount in CAD';
  end if;
  if (p_cad_sol_rate is null) <> (p_rate_at is null) or (p_cad_sol_rate is not null and p_cad_sol_rate <= 0) then
    raise exception 'A rate needs a positive CAD per SOL figure and the time it was quoted';
  end if;

  select * into pitch from public.pitches where id = p_pitch_id;
  if not found or pitch.status <> 'live' or pitch.deadline <= now() then
    raise exception 'This pitch is not open for pledges';
  end if;

  select * into template from public.agreement_versions where version = p_agreement_version;
  if not found then
    raise exception 'That agreement version is not published';
  end if;

  insert into public.pledges (
    pitch_id, backer_id, amount_cad, reward_tier, status,
    agreement_version, agreement_accepted_at, cad_sol_rate, rate_at
  )
  values (
    pitch.id, caller, p_amount_cad, nullif(btrim(coalesce(p_reward_tier, '')), ''), 'pledged',
    template.version, now(), p_cad_sol_rate, p_rate_at
  )
  returning id into pledge_id;

  insert into public.agreement_acceptances (pledge_id, user_id, agreement_version, body_sha256, accepted_at)
  values (pledge_id, caller, template.version, template.body_sha256, now());

  return pledge_id;
end;
$$;

revoke all on function public.close_due_pitches() from public;
revoke all on function public.record_pledge(uuid, numeric, text, text, boolean, numeric, timestamptz) from public;
revoke all on function public.pitch_progress_rows() from public;
revoke all on function public.find_auth_user_by_email(text) from public;
revoke all on function public.link_rhozeland_account(uuid, text, text, boolean, text) from public;
revoke all on function public.import_pitch_from_handoff(uuid, uuid, jsonb, jsonb) from public;
revoke all on function public.verify_pitch_milestone(uuid, text, numeric, timestamptz) from public;

grant execute on function public.record_pledge(uuid, numeric, text, text, boolean, numeric, timestamptz) to authenticated;
grant execute on function public.close_due_pitches() to anon, authenticated, service_role;
grant execute on function public.pitch_progress_rows() to anon, authenticated, service_role;
grant execute on function public.verify_pitch_milestone(uuid, text, numeric, timestamptz) to authenticated, service_role;
grant execute on function public.find_auth_user_by_email(text) to service_role;
grant execute on function public.link_rhozeland_account(uuid, text, text, boolean, text) to service_role;
grant execute on function public.import_pitch_from_handoff(uuid, uuid, jsonb, jsonb) to service_role;

alter table public.agreement_versions enable row level security;
alter table public.pitches enable row level security;
alter table public.pledges enable row level security;
alter table public.pitch_updates enable row level security;
alter table public.saved_pitches enable row level security;
alter table public.pitch_milestones enable row level security;
alter table public.pitch_members enable row level security;
alter table public.completion_receipts enable row level security;
alter table public.account_links enable row level security;
alter table public.handoff_uses enable row level security;
alter table public.agreement_acceptances enable row level security;
alter table public.pitch_follows enable row level security;

grant select on public.agreement_versions to anon, authenticated;
grant select, insert, update, delete on public.pitches to authenticated;
grant select on public.pitches to anon;
grant select, insert, update on public.pledges to authenticated;
grant select, insert on public.pitch_updates to anon, authenticated;
grant select, insert, delete on public.saved_pitches to authenticated;
grant select, insert, update, delete on public.pitch_milestones to authenticated;
grant select on public.pitch_milestones to anon;
grant select, insert, update, delete on public.pitch_members to authenticated;
grant select on public.pitch_members to anon;
grant select on public.completion_receipts to anon, authenticated;
grant select on public.account_links to authenticated;
grant select on public.agreement_acceptances to authenticated;
grant select, insert, delete on public.pitch_follows to authenticated;
grant select on public.pitch_progress to anon, authenticated;

drop policy if exists agreement_public_read on public.agreement_versions;
create policy agreement_public_read on public.agreement_versions
  for select to anon, authenticated
  using (true);

drop policy if exists pitches_public_read on public.pitches;
create policy pitches_public_read on public.pitches
  for select to anon, authenticated
  using (
    status in ('live', 'funded', 'missed')
    or creator_id = (select auth.uid())
  );

drop policy if exists pitches_creator_write on public.pitches;
create policy pitches_creator_insert on public.pitches
  for insert to authenticated
  with check (creator_id = (select auth.uid()));

create policy pitches_creator_update on public.pitches
  for update to authenticated
  using (creator_id = (select auth.uid()))
  with check (creator_id = (select auth.uid()));

create policy pitches_creator_delete on public.pitches
  for delete to authenticated
  using (creator_id = (select auth.uid()) and status = 'draft');

-- Pledges are inserted only by record_pledge, which also writes the acceptance.
create policy pledges_backer_read on public.pledges
  for select to authenticated
  using (
    backer_id = (select auth.uid())
    or exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

create policy pledges_backer_update on public.pledges
  for update to authenticated
  using (backer_id = (select auth.uid()))
  with check (backer_id = (select auth.uid()));

drop policy if exists updates_public_read on public.pitch_updates;
create policy updates_public_read on public.pitch_updates
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id
        and (
          status in ('live', 'funded', 'missed')
          or creator_id = (select auth.uid())
        )
    )
  );

create policy updates_creator_insert on public.pitch_updates
  for insert to authenticated
  with check (
    creator_id = (select auth.uid())
    and exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

drop policy if exists saved_own on public.saved_pitches;
create policy saved_own on public.saved_pitches
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists milestones_read on public.pitch_milestones;
create policy milestones_read on public.pitch_milestones
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id
        and (
          status in ('live', 'funded', 'missed')
          or creator_id = (select auth.uid())
        )
    )
  );

create policy milestones_creator_write on public.pitch_milestones
  for insert to authenticated
  with check (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid())
    )
  );

create policy milestones_creator_update on public.pitch_milestones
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

create policy milestones_creator_delete on public.pitch_milestones
  for delete to authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id and creator_id = (select auth.uid()) and status = 'draft'
    )
  );

drop policy if exists members_read on public.pitch_members;
create policy members_read on public.pitch_members
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id
        and (
          status in ('live', 'funded', 'missed')
          or creator_id = (select auth.uid())
        )
    )
  );

create policy members_creator_write on public.pitch_members
  for all to authenticated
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

drop policy if exists receipts_public_read on public.completion_receipts;
create policy receipts_public_read on public.completion_receipts
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pitches
      where id = pitch_id
        and (
          status in ('live', 'funded', 'missed')
          or creator_id = (select auth.uid())
        )
    )
  );

drop policy if exists account_links_own_read on public.account_links;
create policy account_links_own_read on public.account_links
  for select to authenticated
  using (rhozeos_user_id = (select auth.uid()));

drop policy if exists acceptances_own_read on public.agreement_acceptances;
create policy acceptances_own_read on public.agreement_acceptances
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.pledges pl
      join public.pitches p on p.id = pl.pitch_id
      where pl.id = pledge_id and p.creator_id = (select auth.uid())
    )
  );

drop policy if exists follows_own on public.pitch_follows;
create policy follows_own on public.pitch_follows
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- House demos so the Pitch Room is not empty. Marked demo. Not a token sale.
insert into public.pitches (
  id, creator_id, slug, title, summary, cover, goal_cad, deadline, rewards,
  tokenize_interest, status, is_demo, published_at
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    '00000000-0000-4000-8000-00000000d3a0',
    'solstalgia-mall-demo',
    'Solstalgia Mall',
    'A playable 90s mall in the browser, produced by Rhozeland in Toronto.',
    '/solstalgia/stills/keyart-mall-facade.webp',
    25000,
    '2027-06-01T23:59:59Z',
    '[
      {"name":"Mall key","min_cad":25,"description":"Your name in the shopper club credits.","limit":200},
      {"name":"Concourse night","min_cad":100,"description":"A still from the live build, signed by the house.","limit":40}
    ]'::jsonb,
    false,
    'live',
    true,
    now()
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '00000000-0000-4000-8000-00000000d3a0',
    'server-incognito-demo',
    'Server Incognito',
    'An installation from the Rhozeland creative house at Vector Festival, Toronto.',
    '/projects/server-incognito/cover.jpg',
    12000,
    '2027-04-15T23:59:59Z',
    '[
      {"name":"Room note","min_cad":40,"description":"A printed note from the installation.","limit":80}
    ]'::jsonb,
    true,
    'live',
    true,
    now()
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    '00000000-0000-4000-8000-00000000d3a0',
    'cozal-catalog-demo',
    'Cozal catalog',
    'Holy Water and the catalog pictures, made with Rhozeland in Toronto.',
    '/projects/cozal/holy-water.jpg',
    8000,
    '2027-03-01T23:59:59Z',
    '[
      {"name":"Catalog print","min_cad":50,"description":"A print from the catalog session.","limit":30}
    ]'::jsonb,
    false,
    'live',
    true,
    now()
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '00000000-0000-4000-8000-00000000d3a0',
    'ooak-session-demo',
    'Ooak session',
    'Saint Flair West, The Mask, and At The Shop, produced with Rhozeland in Toronto.',
    '/projects/ooak/cover.jpg',
    15000,
    '2027-08-01T23:59:59Z',
    '[
      {"name":"Session frame","min_cad":75,"description":"A frame from the session.","limit":25}
    ]'::jsonb,
    false,
    'live',
    true,
    now()
  )
on conflict (id) do nothing;

insert into public.pitch_milestones (pitch_id, phase, title, target_date, percent_of_goal, status, sort_order)
select id, phase, title, target_date::date, percent_of_goal, status, sort_order
from (
  values
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Pre-production', 'Mall plan', '2027-01-15', 15, 'delivered', 0),
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Production', 'Playable floors', '2027-03-01', 45, 'in_progress', 1),
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Release', 'Public build', '2027-05-01', 25, 'planned', 2),
    ('11111111-1111-4111-8111-111111111111'::uuid, 'Distribution', 'House screenings', '2027-06-01', 15, 'planned', 3),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'Pre-production', 'Room plan', '2027-01-20', 20, 'in_progress', 0),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'Production', 'Installation build', '2027-03-01', 50, 'planned', 1),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'Release', 'Festival days', '2027-04-01', 20, 'planned', 2),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'Distribution', 'Archive edit', '2027-04-15', 10, 'planned', 3),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Pre-production', 'Catalog edit', '2027-01-10', 20, 'delivered', 0),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Production', 'Prints', '2027-02-01', 40, 'in_progress', 1),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Release', 'Catalog drop', '2027-02-20', 25, 'planned', 2),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Distribution', 'House copies', '2027-03-01', 15, 'planned', 3),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'Pre-production', 'Session plan', '2027-02-01', 20, 'planned', 0),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'Production', 'Recording', '2027-04-01', 40, 'planned', 1),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'Release', 'First release', '2027-06-01', 25, 'planned', 2),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'Distribution', 'House release', '2027-08-01', 15, 'planned', 3)
) as seed(id, phase, title, target_date, percent_of_goal, status, sort_order)
where not exists (
  select 1 from public.pitch_milestones m where m.pitch_id = seed.id
);

do $$
begin
  perform set_config('rhoze.verifying', '1', true);
  update public.pitch_milestones
    set status = 'verified'
    where pitch_id = '11111111-1111-4111-8111-111111111111'
      and title = 'Mall plan';
end $$;

insert into public.completion_receipts (
  id, pitch_id, milestone_id, proof, verified_by, amount_cad
)
select
  '11111111-1111-4111-8111-aaaaaaaaaaaa',
  m.pitch_id,
  m.id,
  '/solstalgia/stills/keyart-mall-facade.webp',
  '00000000-0000-4000-8000-00000000d3a0',
  3750
from public.pitch_milestones m
where m.pitch_id = '11111111-1111-4111-8111-111111111111'
  and m.title = 'Mall plan'
  and not exists (
    select 1 from public.completion_receipts r where r.id = '11111111-1111-4111-8111-aaaaaaaaaaaa'
  );

insert into public.pitch_members (pitch_id, display_name, role, split_percent)
select id, 'Rhozeland', 'Creative house', 100
from public.pitches
where is_demo
  and not exists (
    select 1 from public.pitch_members m where m.pitch_id = pitches.id
  );

-- Hourly closer. Skipped when pg_cron is not installed.
do $cron$
begin
  perform cron.unschedule('close-due-pitches');
exception when others then
  null;
end
$cron$;

do $cron$
begin
  perform cron.schedule(
    'close-due-pitches',
    '15 * * * *',
    $job$select public.close_due_pitches()$job$
  );
exception when others then
  raise notice 'pg_cron schedule skipped';
end
$cron$;
