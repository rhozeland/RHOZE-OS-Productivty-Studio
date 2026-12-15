-- Run this in the Supabase SQL editor for project puielauovddatgqvgxdy.
-- Safe to run more than once. It only removes Ooak.
-- The directory, /backer, and /project/ooak read the app files, not these rows.
-- This does not change Cozal or any other pitch.

delete from public.agreement_acceptances
where pledge_id in (
  select id from public.pledges
  where pitch_id in (
    select id from public.pitches
    where slug ilike '%ooak%' or title ilike '%ooak%'
  )
);

delete from public.completion_receipts
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
)
or milestone_id in (
  select id from public.pitch_milestones
  where pitch_id in (
    select id from public.pitches
    where slug ilike '%ooak%' or title ilike '%ooak%'
  )
);

delete from public.pitch_milestones
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
);

delete from public.pledges
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
);

delete from public.pitch_updates
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
);

delete from public.saved_pitches
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
);

delete from public.pitch_members
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
)
or display_name ilike 'ooak';

delete from public.pitch_follows
where pitch_id in (
  select id from public.pitches
  where slug ilike '%ooak%' or title ilike '%ooak%'
);

do $$
begin
  if to_regclass('public.pitch_likes') is not null then
    delete from public.pitch_likes
    where pitch_id in (
      select id from public.pitches
      where slug ilike '%ooak%' or title ilike '%ooak%'
    );
  end if;

  if to_regclass('public.sponsorship_packages') is not null then
    delete from public.sponsorship_packages
    where pitch_id in (
      select id from public.pitches
      where slug ilike '%ooak%' or title ilike '%ooak%'
    );
  end if;

  if to_regclass('public.investor_interest') is not null then
    delete from public.investor_interest
    where pitch_id in (
      select id from public.pitches
      where slug ilike '%ooak%' or title ilike '%ooak%'
    );
  end if;
end $$;

delete from public.pitches
where slug ilike '%ooak%' or title ilike '%ooak%';

-- A profile that is only named Ooak should not stay in the directory data.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'display_name'
  ) then
    update public.profiles
    set display_name = 'Creator'
    where display_name ilike 'ooak';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'username'
  ) then
    update public.profiles
    set username = 'creator-' || left(id::text, 8)
    where username ilike 'ooak';
  end if;
end $$;
