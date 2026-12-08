-- Rhozeland Backer demo seed.
-- Run this by hand in the Supabase SQL editor after the Backer migrations.
-- Do not move this file into supabase/migrations. Nothing applies it on its own.
--
-- Before you run it:
--   1. Set owner_id to your auth.users id (Authentication → Users).
--   2. Optional: set demo_treasury to a Devnet address you control.
--      It must be base58, 32 to 44 characters, or the insert is rejected.
--   3. Optional: set demo_mint to an existing pump.fun mint.
--      Leave it NULL and the second project stays "No token linked"
--      until you paste an address and set backer_tokenized.

DO $$
DECLARE
  owner_id uuid := '00000000-0000-0000-0000-000000000000'; -- REPLACE
  demo_treasury text := NULL; -- REPLACE with a Devnet treasury, or leave NULL
  demo_mint text := NULL;     -- REPLACE with an existing mint, or leave NULL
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

  -- Tokenized sample. Stays unlinked until demo_mint is a real address.
  INSERT INTO public.projects (
    user_id, title, description, is_public, currency,
    pitch_ask_cad, backer_tokenized, linked_token_mint, linked_token_ticker, devnet_treasury
  ) VALUES (
    owner_id,
    'Harbor Single',
    'A demo pitch that can link an existing token. RhozeOS does not launch it.',
    true,
    'CAD',
    1000,
    demo_mint IS NOT NULL,
    demo_mint,
    CASE WHEN demo_mint IS NULL THEN NULL ELSE 'DEMO' END,
    demo_treasury
  );
END $$;
