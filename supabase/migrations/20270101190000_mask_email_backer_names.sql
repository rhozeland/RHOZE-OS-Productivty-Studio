-- Public and team backer lists must never print an email address as a name.
-- Some live profiles store the account email in display_name or username.
-- CREATE OR REPLACE only. Same signatures. Nothing is dropped.
-- This migration still needs to be applied to the live Supabase project.

create or replace function public.pitch_safe_backer_name(p_display_name text, p_username text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
    case
      when nullif(btrim(coalesce(p_display_name, '')), '') is null then null
      when position('@' in p_display_name) > 0 then null
      when btrim(p_display_name) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then null
      else nullif(btrim(p_display_name), '')
    end,
    case
      when nullif(btrim(coalesce(p_username, '')), '') is null then null
      when position('@' in p_username) > 0 then null
      when btrim(p_username) ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then null
      else nullif(btrim(p_username), '')
    end,
    'Backer'
  );
$$;

create or replace function public.pitch_public_backers(p_pitch_id uuid)
returns table (
  display_name text,
  avatar_url text,
  reward_tier text,
  backed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when coalesce(pr.is_public, true) and coalesce(pr.ban_status, 'active') = 'active'
        then public.pitch_safe_backer_name(pr.display_name, pr.username)
      else null
    end as display_name,
    case
      when coalesce(pr.is_public, true) and coalesce(pr.ban_status, 'active') = 'active'
        then pr.avatar_url
      else null
    end as avatar_url,
    latest.reward_tier,
    latest.created_at as backed_at
  from (
    select distinct on (pl.backer_id)
      pl.backer_id,
      pl.reward_tier,
      pl.created_at
    from public.pledges pl
    join public.pitches p on p.id = pl.pitch_id
    where pl.pitch_id = p_pitch_id
      and pl.status = 'paid'
      and p.status in ('live', 'funded', 'missed')
    order by pl.backer_id, pl.created_at desc
  ) latest
  left join public.profiles pr on pr.user_id = latest.backer_id
  order by latest.created_at desc
  limit 24;
$$;

grant execute on function public.pitch_public_backers(uuid) to anon, authenticated, service_role;

-- Keep the team list on the same safe label if the earlier team migration already ran.
create or replace function public.pitch_team_backers(p_pitch_id uuid)
returns table (
  row_id uuid,
  backer_id uuid,
  display_name text,
  avatar_url text,
  profile_public boolean,
  reward_tier text,
  pass_label text,
  amount_cad numeric,
  usdc_received numeric,
  currency text,
  payment_rail text,
  status text,
  backed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_view_pitch_backers(p_pitch_id) then
    return;
  end if;

  return query
  with pledge_rows as (
    select
      pl.id as row_id,
      pl.backer_id,
      pl.reward_tier,
      pl.amount_cad,
      pl.usdc_received,
      case
        when pl.usdc_received is not null or pl.cluster is not null then 'USDC'
        else 'CAD'
      end as currency,
      case
        when pl.usdc_received is not null or pl.cluster is not null then 'USDC'
        else 'Square'
      end as payment_rail,
      pl.status,
      pl.created_at as backed_at
    from public.pledges pl
    where pl.pitch_id = p_pitch_id
  ),
  backing_rows as (
    select
      b.id as row_id,
      b.backer_id,
      null::text as reward_tier,
      b.amount_cad,
      null::numeric as usdc_received,
      case
        when upper(coalesce(b.input_currency, '')) in ('USDC', 'USD') then 'USDC'
        when upper(coalesce(b.input_currency, '')) in ('SOL') then 'SOL'
        else 'CAD'
      end as currency,
      case
        when upper(coalesce(b.input_currency, '')) in ('USDC', 'USD') then 'USDC'
        when upper(coalesce(b.input_currency, '')) in ('SOL') then 'SOL'
        else 'Square'
      end as payment_rail,
      b.status,
      b.created_at as backed_at
    from public.backings b
    where b.project_id = p_pitch_id
      and not exists (
        select 1 from pledge_rows pr where pr.backer_id = b.backer_id
      )
  ),
  combined as (
    select * from pledge_rows
    union all
    select * from backing_rows
  )
  select
    c.row_id,
    c.backer_id,
    public.pitch_safe_backer_name(pr.display_name, pr.username) as display_name,
    case
      when coalesce(pr.is_public, true) and coalesce(pr.ban_status, 'active') = 'active'
        then pr.avatar_url
      else null
    end as avatar_url,
    (
      coalesce(pr.is_public, true)
      and coalesce(pr.ban_status, 'active') = 'active'
    ) as profile_public,
    c.reward_tier,
    coalesce(t.name, case when bp.id is not null then 'Backer Pass' else null end) as pass_label,
    c.amount_cad,
    c.usdc_received,
    c.currency,
    c.payment_rail,
    c.status,
    c.backed_at
  from combined c
  left join public.profiles pr on pr.user_id = c.backer_id
  left join lateral (
    select pass.id, pass.tier_id
    from public.backer_passes pass
    where pass.status = 'issued'
      and (
        pass.pledge_id = c.row_id
        or pass.backing_id = c.row_id
        or (pass.pitch_id = p_pitch_id and pass.backer_id = c.backer_id)
      )
    order by pass.created_at desc
    limit 1
  ) bp on true
  left join public.backer_pass_tiers t on t.id = bp.tier_id
  order by c.backed_at desc
  limit 500;
end;
$$;

revoke all on function public.pitch_team_backers(uuid) from public, anon;
grant execute on function public.pitch_team_backers(uuid) to authenticated, service_role;
