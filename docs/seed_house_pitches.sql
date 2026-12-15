-- House pitches for the live Pitch Room.
-- Not a migration. Run once in the SQL editor for project puielauovddatgqvgxdy.
-- Pledged totals stay at 0. Do not insert pledges or receipt amounts.

-- Drop the sample receipt the first migration inserted. It is not money raised.
delete from public.completion_receipts
where id = '11111111-1111-4111-8111-aaaaaaaaaaaa';

insert into public.pitches (
  id, creator_id, slug, title, summary, cover, goal_cad, deadline, rewards,
  tokenize_interest, status, is_demo, published_at, story
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    '00000000-0000-4000-8000-00000000d3a0',
    'solstalgia-mall',
    'Solstalgia Mall',
    'A playable 90s mall in the browser, produced by Rhozeland in Toronto.',
    '/solstalgia/stills/keyart-mall-facade.webp',
    25000,
    '2027-06-01T23:59:59Z',
    '[{"name":"Mall key","min_cad":25,"description":"Your name in the shopper club credits.","limit":200}]'::jsonb,
    false, 'live', true, now(),
    'A mall you can walk. The lights, the food court, and the roof are already in the build.'
  ),
  (
    '55555555-5555-4555-8555-555555555555',
    '00000000-0000-4000-8000-00000000d3a0',
    'rhozeland-house',
    'Rhozeland',
    'The Toronto creative house. Part 1 lives at rhozeland.com. This pitch is the next season of the house.',
    '/projects/cozal/studio.jpg',
    40000,
    '2027-09-01T23:59:59Z',
    '[{"name":"House note","min_cad":50,"description":"A note from the season.","limit":100}]'::jsonb,
    false, 'live', true, now(),
    'Ten years in Toronto. This page is the work, not a coin.'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    '00000000-0000-4000-8000-00000000d3a0',
    'server-incognito',
    'Server Incognito',
    'An installation from the Rhozeland creative house at Vector Festival, Toronto.',
    '/projects/server-incognito/cover.jpg',
    12000,
    '2027-04-15T23:59:59Z',
    '[{"name":"Room note","min_cad":40,"description":"A printed note from the installation.","limit":80}]'::jsonb,
    false, 'live', true, now(),
    'A room that keeps its name to itself.'
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    '00000000-0000-4000-8000-00000000d3a0',
    'cozal-live-run',
    'Cozal: Live Run',
    'Cozal is taking his music on the road. Back a run of live shows across Ontario, with the marketing and content to grow every stop.',
    '/projects/cozal/holy-water.jpg',
    10000,
    '2027-02-13T23:59:59Z',
    '[
      {"name":"Supporter","min_cad":15,"description":"Your name in the recap credits, and early access to the recap film.","limit":null},
      {"name":"Front row","min_cad":35,"description":"A presale ticket to a show, plus Supporter perks.","limit":null},
      {"name":"Collector","min_cad":75,"description":"Signed merch and exclusive live recordings, plus Front row perks.","limit":null},
      {"name":"Inner circle","min_cad":150,"description":"A meet and greet at a show, plus everything above.","limit":null}
    ]'::jsonb,
    false, 'live', true, now(),
    'Cozal has built his catalog with Rhozeland: Lisa, Oba Oba, Angels In The Snow, Holy Water, Sefra and My Greatest Gift Of Life, with Sefra past 100,000 YouTube views. The next step is the stage. This run funds the shows and the marketing behind them, so every performance reaches new fans and comes back as content.'
  )
on conflict (id) do update set
  title = excluded.title,
  summary = excluded.summary,
  cover = excluded.cover,
  goal_cad = excluded.goal_cad,
  deadline = excluded.deadline,
  rewards = excluded.rewards,
  status = 'live',
  is_demo = true,
  slug = excluded.slug,
  story = excluded.story,
  contribution = 'Marketing for the run is included.',
  published_at = coalesce(public.pitches.published_at, now());

-- Cozal phases. Pledged stays 0. These amounts are how the goal is used.
delete from public.completion_receipts
where pitch_id = '33333333-3333-4333-8333-333333333333'
   or milestone_id in (
     select id from public.pitch_milestones
     where pitch_id = '33333333-3333-4333-8333-333333333333'
   );

delete from public.pitch_milestones
where pitch_id = '33333333-3333-4333-8333-333333333333';

insert into public.pitch_milestones (pitch_id, phase, title, amount_cad, percent_of_goal, status, sort_order)
values
  ('33333333-3333-4333-8333-333333333333', 'Booking and routing', 'Lock venues and dates, plan the route.', 1500, 15, 'planned', 0),
  ('33333333-3333-4333-8333-333333333333', 'Rehearsal and show production', 'Band rehearsals, live arrangements, stage visuals.', 2500, 25, 'planned', 1),
  ('33333333-3333-4333-8333-333333333333', 'Marketing rollout and content', 'Tour trailer, short-form content, paid promo in each city.', 3000, 30, 'planned', 2),
  ('33333333-3333-4333-8333-333333333333', 'The shows', 'Travel, crew and gear for each stop.', 2500, 25, 'planned', 3),
  ('33333333-3333-4333-8333-333333333333', 'Recap release', 'A live recap film and live recordings for backers.', 500, 5, 'planned', 4);

-- Investor interest, once that column exists.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pitches' and column_name = 'investor_interest'
  ) then
    update public.pitches set investor_interest = true
    where id = '33333333-3333-4333-8333-333333333333';
  end if;
end $$;

-- Brand packages. No pledged money. Skip if the table is not there yet.
do $$
begin
  if to_regclass('public.sponsorship_packages') is null then
    return;
  end if;
  delete from public.sponsorship_packages
  where pitch_id = '33333333-3333-4333-8333-333333333333';
  insert into public.sponsorship_packages (id, pitch_id, name, amount_cad, deliverables, sort_order)
  values
    (
      '33333333-3333-4333-8333-000000000501',
      '33333333-3333-4333-8333-333333333333',
      'Show partner',
      500,
      '["Logo on stage visuals at one show","Shoutout from stage","3 tagged posts"]'::jsonb,
      0
    ),
    (
      '33333333-3333-4333-8333-000000000502',
      '33333333-3333-4333-8333-333333333333',
      'Content partner',
      1500,
      '["Product placed in tour content","One branded short","6 months usage rights","Reach report"]'::jsonb,
      1
    ),
    (
      '33333333-3333-4333-8333-000000000503',
      '33333333-3333-4333-8333-333333333333',
      'Presenting partner',
      3000,
      '["Presented by on all tour content","Banner at every show","Three branded shorts","Reach report"]'::jsonb,
      2
    );
end $$;
