-- The role screen writes profiles.account_type. Live databases that never
-- received that column reject "Continue as Supporter".
-- payer_wallet is the USDC refund address, so a signed-in browser cannot
-- change it after the pledge is created.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_type_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_type_check
  CHECK (account_type IS NULL OR account_type IN ('creator', 'supporter', 'brand', 'investor'));

-- A signed-in person may update only their own profile row.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.pitch_guard_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF tg_table_name = 'pitches' THEN
    IF new.status IN ('funded', 'missed')
      AND (tg_op = 'INSERT' OR old.status IS DISTINCT FROM new.status)
      AND current_setting('rhoze.closing_pitches', true) IS DISTINCT FROM '1'
    THEN
      RAISE EXCEPTION 'Funded and missed are set when the deadline closes';
    END IF;
    IF new.status = 'live' AND new.published_at IS NULL THEN
      new.published_at = now();
    END IF;
    new.updated_at = now();
  ELSIF tg_table_name = 'pitch_milestones' THEN
    IF new.status = 'verified'
      AND (tg_op = 'INSERT' OR old.status IS DISTINCT FROM 'verified')
      AND current_setting('rhoze.verifying', true) IS DISTINCT FROM '1'
    THEN
      RAISE EXCEPTION 'Verification goes through verify_pitch_milestone';
    END IF;
  ELSIF tg_table_name = 'pledges' THEN
    -- Signed-in browsers cannot write settlement fields. Service role has no auth.uid().
    IF tg_op = 'UPDATE'
      AND (SELECT auth.uid()) IS NOT NULL
      AND current_setting('rhoze.closing_pitches', true) IS DISTINCT FROM '1'
    THEN
      IF new.amount_cad IS DISTINCT FROM old.amount_cad
        OR new.charged_cad IS DISTINCT FROM old.charged_cad
        OR new.points_applied IS DISTINCT FROM old.points_applied
        OR new.pitch_id IS DISTINCT FROM old.pitch_id
        OR new.backer_id IS DISTINCT FROM old.backer_id
        OR new.status IS DISTINCT FROM old.status
        OR new.agreement_version IS DISTINCT FROM old.agreement_version
        OR new.agreement_accepted_at IS DISTINCT FROM old.agreement_accepted_at
        OR new.tx_signature IS DISTINCT FROM old.tx_signature
        OR new.cluster IS DISTINCT FROM old.cluster
        OR new.cad_sol_rate IS DISTINCT FROM old.cad_sol_rate
        OR new.rate_at IS DISTINCT FROM old.rate_at
        OR new.square_order_id IS DISTINCT FROM old.square_order_id
        OR new.square_payment_id IS DISTINCT FROM old.square_payment_id
        OR new.square_checkout_id IS DISTINCT FROM old.square_checkout_id
        OR new.payer_wallet IS DISTINCT FROM old.payer_wallet
      THEN
        RAISE EXCEPTION 'Payment fields can only be written by settlement';
      END IF;
    END IF;
    IF new.cluster IS NOT NULL
      AND new.cluster NOT IN ('devnet', 'mainnet', 'mainnet-beta')
    THEN
      RAISE EXCEPTION 'Pledge cluster must be devnet or mainnet';
    END IF;
  END IF;
  RETURN new;
END;
$$;
