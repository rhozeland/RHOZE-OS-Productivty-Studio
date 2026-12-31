-- Public supporter list for a live pitch.
-- Only paid pledges appear. Amounts, emails, and payment ids stay private.
-- A private or banned profile is listed as a nameless backer.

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
        then nullif(btrim(coalesce(pr.display_name, pr.username, '')), '')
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
