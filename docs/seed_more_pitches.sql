-- FUS Freestyles Season 2, plus the Solstalgia and Server Incognito sheets.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Pledged stays 0. This file does not insert pledges.

insert into public.pitches (
  id, creator_id, slug, title, summary, cover, goal_cad, deadline, rewards,
  tokenize_interest, status, is_demo, published_at, story, cultural_context, contribution
)
values (
  '66666666-6666-4666-8666-666666666666',
  '00000000-0000-4000-8000-00000000d3a0',
  'fus-freestyles-season-2',
  'FUS Freestyles: Season 2',
  'A weekly livestream where Toronto rappers freestyle over the FUS instrumentals. Season 1 ran five weeks in 2025. This pitch is Season 2.',
  '/projects/fus/fus-still-01.jpg',
  5000,
  '2027-03-31T23:59:59Z',
  '[
    {"name":"Supporter","min_cad":10,"description":"Your name with the season.","limit":null},
    {"name":"Front row","min_cad":25,"description":"A closer seat to the streams, plus Supporter.","limit":null},
    {"name":"Collector","min_cad":60,"description":"Signed merch from the season, plus Front row.","limit":null},
    {"name":"Inner circle","min_cad":120,"description":"An on-stream shoutout and signed merch, plus everything above.","limit":null}
  ]'::jsonb,
  false, 'live', true, now(),
  'FUS is a Rhozeland music project: a 10-track instrumental hip-hop EP from Sep 2025, with Straightdizzy, Roosevelth and MARV, and FUS Freestyles, a weekly livestream cypher. Season 1 was five livestreams, Sep 7 to Oct 5, 2025. The EP launch post on X reached 1,688 impressions. Season 2 is the next run of the series.',
  'Livestream view counts were not on file as of Dec 15, 2026. The number we have is the launch post: 1,688 impressions.',
  'Rhozeland leads concept, the livestream, clipping, and the season plan.'
)
on conflict (id) do update set
  slug = excluded.slug,
  title = excluded.title,
  summary = excluded.summary,
  cover = excluded.cover,
  goal_cad = excluded.goal_cad,
  deadline = excluded.deadline,
  rewards = excluded.rewards,
  tokenize_interest = false,
  status = 'live',
  story = excluded.story,
  cultural_context = excluded.cultural_context,
  contribution = excluded.contribution;

update public.pitches set
  slug = 'solstalgia-mall',
  title = 'Solstalgia Mall',
  summary = 'A playable 1990s mall in the browser, made by Rhozeland in Toronto. Play it at solstalgia.online.',
  cover = '/projects/solstalgia/poster.jpg',
  goal_cad = 25000,
  tokenize_interest = false,
  story = 'Solstalgia Mall is a playable liminal horror game: a 1990s department-store mall that never reopened. It runs in the browser at solstalgia.online. Rhozeland made it in Toronto with game dev Ezra. The launch livestream was Oct 31, 2026. A 14-page Roadmap Book was written in Oct 2026.',
  cultural_context = 'On X, @solstalgia_mall has 80 followers and 11,163 impressions across its posts, as of Dec 15, 2026. YouTube @SolstalgiaMall has 848 views.',
  contribution = 'Rhozeland led concept, the game with Ezra, trailers, and the launch livestream.'
where id = '11111111-1111-4111-8111-111111111111';

update public.pitches set
  slug = 'server-incognito',
  title = 'Server Incognito',
  summary = 'A temporary installation by Michael Lé at Vector Festival 2025, InterAccess, Toronto. Co-presented with LIFT.',
  cover = '/projects/server-incognito/si-still-01.jpg',
  goal_cad = 12000,
  tokenize_interest = false,
  story = 'Server Incognito is a temporary digital installation by Michael Lé. It is a website that only exists when the connection is lost, asking visitors to sit with absence instead of a page that never goes dark. It was in the window gallery at InterAccess, Toronto, for Vector Festival 2025, Jul 10 to Aug 9, 2025, co-presented with LIFT. The press photos are by Liam Mackenzie Photography.',
  cultural_context = 'A Rhozeland post on X, Aug 15, 2025, reached 618 impressions.',
  contribution = 'Rhozeland led concept, the website, the window installation, and the festival application.'
where id = '22222222-2222-4222-8222-222222222222';

-- Replace phases. No pledge rows. Receipts tied to the old phases are removed first.
delete from public.completion_receipts
where pitch_id in (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
)
or milestone_id in (
  select id from public.pitch_milestones
  where pitch_id in (
    '66666666-6666-4666-8666-666666666666',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222'
  )
);

delete from public.pitch_milestones
where pitch_id in (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
);

insert into public.pitch_milestones (pitch_id, phase, title, amount_cad, percent_of_goal, status, sort_order)
values
  ('66666666-6666-4666-8666-666666666666', 'Season planning and booking', 'Lock the season plan and the artists.', 750, 15, 'planned', 0),
  ('66666666-6666-4666-8666-666666666666', 'Live production', 'Six episodes, cameras and the stream.', 2250, 45, 'planned', 1),
  ('66666666-6666-4666-8666-666666666666', 'Clips and promotion', 'Cutdowns and promotion from the episodes.', 1500, 30, 'planned', 2),
  ('66666666-6666-4666-8666-666666666666', 'EP release', 'The season''s recorded release.', 500, 10, 'planned', 3),
  ('11111111-1111-4111-8111-111111111111', 'Weekly updates', 'Four streams, patch notes, and clip packs.', null, 15, 'planned', 0),
  ('11111111-1111-4111-8111-111111111111', 'The playable mall', 'Live in the browser at solstalgia.online.', null, 45, 'delivered', 1),
  ('11111111-1111-4111-8111-111111111111', 'Launch livestream', 'Livestream 1 was Oct 31, 2026.', null, 25, 'delivered', 2),
  ('11111111-1111-4111-8111-111111111111', 'Venue interest', 'See-Scape said yes to a collab idea on Nov 16, 2026.', null, 15, 'planned', 3),
  ('22222222-2222-4222-8222-222222222222', 'Vector Festival 2025', 'Window gallery at InterAccess, Jul 10 to Aug 9, 2025.', null, 20, 'delivered', 0),
  ('22222222-2222-4222-8222-222222222222', 'Co-presented with LIFT', 'Listed with LIFT on the festival bill.', null, 50, 'delivered', 1),
  ('22222222-2222-4222-8222-222222222222', 'Installation photos', 'Press photos by Liam Mackenzie Photography.', null, 20, 'delivered', 2),
  ('22222222-2222-4222-8222-222222222222', 'Next run', 'A second venue is still being planned.', null, 10, 'planned', 3);

-- Named people. No follower rows.
delete from public.pitch_members
where pitch_id in (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222'
);

insert into public.pitch_members (pitch_id, display_name, role, split_percent)
values
  ('66666666-6666-4666-8666-666666666666', 'Rhozeland', 'Creative house', 0),
  ('66666666-6666-4666-8666-666666666666', 'Straightdizzy', 'Artist', 0),
  ('66666666-6666-4666-8666-666666666666', 'MARV', 'Producer', 0),
  ('11111111-1111-4111-8111-111111111111', 'Michael Lé', 'Founder and host', 0),
  ('11111111-1111-4111-8111-111111111111', 'Ezra', 'Game dev', 0),
  ('11111111-1111-4111-8111-111111111111', 'MARV', 'Producer', 0),
  ('22222222-2222-4222-8222-222222222222', 'Michael Lé', 'Artist', 0),
  ('22222222-2222-4222-8222-222222222222', 'Rhozeland', 'Creative house', 0);

do $$
begin
  if to_regclass('public.sponsorship_packages') is null then
    return;
  end if;
  delete from public.sponsorship_packages
  where pitch_id = '66666666-6666-4666-8666-666666666666';
  insert into public.sponsorship_packages (id, pitch_id, name, amount_cad, deliverables, sort_order)
  values
    ('66666666-6666-4666-8666-000000000501', '66666666-6666-4666-8666-666666666666', 'Episode partner', 500, '["Logo in one episode''s stream scenes","Shoutout on that stream"]'::jsonb, 0),
    ('66666666-6666-4666-8666-000000000502', '66666666-6666-4666-8666-666666666666', 'Season partner', 1500, '["Logo across the season","A clip pack from the episodes"]'::jsonb, 1);
end $$;
