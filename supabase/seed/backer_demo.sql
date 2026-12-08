-- Rhozeland Backer demo seed.
-- Run this by hand in the Supabase SQL editor after the Backer migrations.
-- Do not move this file into supabase/migrations. Nothing applies it on its own.
--
-- Before you run it, set owner_id to your auth.users id.
-- The treasury and the $RHOZE mint below are the demo values Michael chose.
-- The treasury is the $RHOZE deployer, already public in the repo.
-- The mint is the existing pump.fun coin. RhozeOS does not launch it.

DO $$
DECLARE
  owner_id uuid := '00000000-0000-0000-0000-000000000000'; -- REPLACE
  demo_treasury text := '6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr';
  demo_mint text := '7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump';
BEGIN
  IF owner_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Replace owner_id with a real auth.users id before running this seed.';
  END IF;

  -- Pitch with a 1,000 CAD goal and no token.
  INSERT INTO public.projects (
    user_id, title, description, is_public, currency,
    pitch_ask_cad, backer_tokenized, linked_token_mint, devnet_treasury
  ) VALUES (
    owner_id,
    'Night Market EP',
    'A demo pitch with no token. Backers see the CAD goal first.',
    true,
    'CAD',
    1000,
    false,
    NULL,
    demo_treasury
  );

  -- Tokenized sample: the existing $RHOZE mint, link only.
  INSERT INTO public.projects (
    user_id, title, description, is_public, currency,
    pitch_ask_cad, backer_tokenized, linked_token_mint, linked_token_name,
    linked_token_ticker, devnet_treasury
  ) VALUES (
    owner_id,
    'Rhozeland $RHOZE',
    'A demo pitch linked to the existing $RHOZE token. RhozeOS does not launch it.',
    true,
    'CAD',
    1000,
    true,
    demo_mint,
    '$RHOZE',
    'RHOZE',
    demo_treasury
  );
END $$;
