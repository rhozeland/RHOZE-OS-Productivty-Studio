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
    '/pitch-covers/rhoze.jpg',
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
    'cozal',
    'Cozal',
    'Holy Water and the catalog pictures, made with Rhozeland in Toronto.',
    '/projects/cozal/holy-water.jpg',
    8000,
    '2027-03-01T23:59:59Z',
    '[{"name":"Catalog print","min_cad":50,"description":"A print from the catalog session.","limit":30}]'::jsonb,
    false, 'live', true, now(),
    'Catalog pictures from the house archive.'
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '00000000-0000-4000-8000-00000000d3a0',
    'ooak',
    'Ooak',
    'Saint Flair West, The Mask, and At The Shop, produced with Rhozeland in Toronto.',
    '/projects/ooak/cover.jpg',
    15000,
    '2027-08-01T23:59:59Z',
    '[{"name":"Session frame","min_cad":75,"description":"A frame from the session.","limit":25}]'::jsonb,
    false, 'live', true, now(),
    'A session produced with the house in Toronto.'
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
  story = excluded.story,
  published_at = coalesce(public.pitches.published_at, now());
