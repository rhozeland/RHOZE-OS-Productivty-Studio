-- Keep Cozal fan rewards and brand packages aligned with the published deal room.
-- Front Row $25, Backstage $100, Producer Circle $500.
-- Brand packages stay custom quotes: Presenting, Session, Content.

update public.pitches
set
  summary = 'Help Cozal take his music live and on camera, with the team behind Sefra and Holy Water.',
  story = 'Cozal is a Canadian singer and songwriter from Toronto. The Live Run funds live sessions and streams, filmed with Rhozeland, so each moment also becomes video. Dates and venues will be posted when they are set.',
  rewards = '[
  {"name":"Front Row","min_cad":25,"description":"Your name in the thank-you credits and the recap of the Live Run.","limit":null},
  {"name":"Backstage","min_cad":100,"description":"Everything in Front Row, plus a behind-the-scenes cut from the live sessions before it is public.","limit":null},
  {"name":"Producer Circle","min_cad":500,"description":"Everything in Backstage, plus a credit as a supporter on the main release and an invitation to a private listening session.","limit":null}
]'::jsonb
where id = '33333333-3333-4333-8333-333333333333';

do $$
begin
  if to_regclass('public.sponsorship_packages') is null then
    return;
  end if;

  update public.sponsorship_packages
  set name = 'Presenting partner',
      amount_cad = 0,
      deliverables = '["Naming on the Live Run, logo on stream and recap, a branded segment, short-form videos and photos."]'::jsonb,
      sort_order = 0
  where id = '33333333-3333-4333-8333-000000000501';

  update public.sponsorship_packages
  set name = 'Session partner',
      amount_cad = 0,
      deliverables = '["One live session carries your brand, with short-form videos and photos cut for your channels."]'::jsonb,
      sort_order = 1
  where id = '33333333-3333-4333-8333-000000000502';

  update public.sponsorship_packages
  set name = 'Content partner',
      amount_cad = 0,
      deliverables = '["Short-form videos and photos made for your brand using the Live Run footage."]'::jsonb,
      sort_order = 2
  where id = '33333333-3333-4333-8333-000000000503';
end $$;
