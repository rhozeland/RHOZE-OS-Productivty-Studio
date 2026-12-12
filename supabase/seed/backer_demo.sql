-- Optional Backer rows for the four verified Rhozeland campaigns.
-- Run this by hand in the Supabase SQL editor after the Backer migrations.
-- Do not move this file into supabase/migrations. Nothing applies it on its own.
--
-- Before you run it, set owner_id to your auth.users id.
-- Only $RHOZE has a public mint in this repo. The other three are real projects
-- and are inserted without a made-up contract address.

DO $$
DECLARE
  owner_id uuid := '00000000-0000-0000-0000-000000000000'; -- REPLACE
  rhoze_treasury text := '6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr';
  rhoze_mint text := '7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump';
BEGIN
  IF owner_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Replace owner_id with a real auth.users id before running this seed.';
  END IF;

  INSERT INTO public.projects (
    user_id, title, description, is_public, currency,
    backer_tokenized, linked_token_mint, linked_token_name,
    linked_token_ticker, devnet_treasury
  ) VALUES (
    owner_id,
    'Rhozeland $RHOZE',
    'Flagship live community campaign. Livestreams, chart, and DevNet backing.',
    true,
    'CAD',
    true,
    rhoze_mint,
    '$RHOZE',
    'RHOZE',
    rhoze_treasury
  );

  INSERT INTO public.projects (
    user_id, title, description, is_public, currency, backer_tokenized, devnet_treasury
  ) VALUES
    (owner_id, 'Server Incognito', 'Rhozeland tokenized project.', true, 'CAD', true, rhoze_treasury),
    (owner_id, 'Cozal', 'Artist collaboration. Rhozeland minted an on-chain collectible.', true, 'CAD', true, rhoze_treasury),
    (owner_id, 'Ooak', 'Artist collaboration. Rhozeland minted an on-chain release.', true, 'CAD', true, rhoze_treasury);
END $$;
