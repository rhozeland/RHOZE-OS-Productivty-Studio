-- Finish rhozeland.com imports: pitch media, an unset goal, and owner file reads.
-- Safe to re-run.

-- Pitch pages read this table for cover stills and films.
create table if not exists public.pitch_media (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null references public.pitches (id) on delete cascade,
  kind text not null default 'image' check (kind in ('image', 'video')),
  url text not null,
  caption text not null default '',
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists pitch_media_pitch_idx
  on public.pitch_media (pitch_id, sort);

alter table public.pitch_media enable row level security;

grant select on public.pitch_media to anon, authenticated;
grant insert, update, delete on public.pitch_media to authenticated;

drop policy if exists pitch_media_read on public.pitch_media;
create policy pitch_media_read on public.pitch_media
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.pitches
      where pitches.id = pitch_media.pitch_id
        and (
          pitches.status in ('live', 'funded', 'missed')
          or pitches.creator_id = (select auth.uid())
        )
    )
  );

drop policy if exists pitch_media_creator_write on public.pitch_media;
create policy pitch_media_creator_write on public.pitch_media
  for all to authenticated
  using (
    exists (
      select 1 from public.pitches
      where pitches.id = pitch_media.pitch_id
        and pitches.creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.pitches
      where pitches.id = pitch_media.pitch_id
        and pitches.creator_id = (select auth.uid())
    )
  );

-- A blank imported goal stays empty. Live pitches still need a real goal before backing.
alter table public.pitches alter column goal_cad drop not null;

alter table public.pitches drop constraint if exists pitches_goal_cad_check;
alter table public.pitches
  add constraint pitches_goal_cad_check
  check (goal_cad is null or goal_cad > 0);

-- Imported drafts that were given a placeholder CA$1 goal go back to unset.
update public.pitches
set goal_cad = null,
    rhozeland_seller = false
where imported_from = 'rhozeland'
  and status = 'draft'
  and goal_cad = 1
  and coalesce(rewards, '[]'::jsonb) = '[]'::jsonb;

-- Keep import_pitch_from_handoff from inventing a CA$1 goal.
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

  -- Missing goal stays null so backing cannot open on a placeholder amount.
  goal := handoff.goal_cad;
  if goal is not null and goal <= 0 then
    goal := null;
  end if;
  slug := lower(regexp_replace(coalesce(handoff.slug, handoff.title), '[^a-zA-Z0-9]+', '-', 'g'));
  slug := trim(both '-' from slug);
  if slug = '' then
    slug := 'pitch';
  end if;
  slug := left(slug, 48) || '-' || left(replace(handoff.id::text, '-', ''), 8);

  insert into public.pitches (
    creator_id, slug, title, summary, cover, goal_cad, deadline, rewards,
    tokenize_interest, status, published_at, rhozeland_seller, imported_from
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
    null,
    false,
    'rhozeland'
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

-- Owners can open files copied into the private import bucket.
drop policy if exists "read own rhozeland import files" on storage.objects;
create policy "read own rhozeland import files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'rhozeland-imports'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
