-- Four phases for the Rhozeland house pitch. The goal is 40000 CAD.
-- Pledged stays 0. Safe to run again: old phases for this pitch are replaced.
-- Run in the Supabase SQL editor after docs/seed_house_pitches.sql.

do $$
declare
  pid uuid;
begin
  select id into pid from public.pitches where slug = 'rhozeland-house' limit 1;
  if pid is null then
    raise notice 'rhozeland-house pitch was not found';
    return;
  end if;

  delete from public.completion_receipts
  where milestone_id in (select id from public.pitch_milestones where pitch_id = pid);

  delete from public.pitch_milestones where pitch_id = pid;

  insert into public.pitch_milestones (pitch_id, phase, title, amount_cad, percent_of_goal, status, sort_order)
  values
    (pid, 'Production kit and crew', 'Cameras, sound, and the people who run the day.', 16000, 40, 'planned', 0),
    (pid, 'Artist and brand projects', 'The work made with artists and brands.', 12000, 30, 'planned', 1),
    (pid, 'RhozeOS launch in Toronto', 'Open the live project OS in the city.', 8000, 20, 'planned', 2),
    (pid, 'Showcase and recap', 'A public showing and a recap of the season.', 4000, 10, 'planned', 3);
end $$;
