-- Prevent profile INSERTs from establishing token claims or forging
-- submission/review state. Signup and profile-recovery inserts remain valid
-- because they create profiles without these token fields.
CREATE OR REPLACE FUNCTION public.enforce_profile_token_approval_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  -- Basic profile creation uses null token fields and the default 'none'
  -- status. No caller role may establish token values, approval status,
  -- submission timestamps, or review metadata during profile creation.
  IF NEW.token_mint_address IS NOT NULL
     OR NEW.token_ticker IS NOT NULL
     OR NEW.token_mint_address_pending IS NOT NULL
     OR NEW.token_ticker_pending IS NOT NULL
     OR NEW.token_submission_status IS DISTINCT FROM 'none'
     OR NEW.token_submitted_at IS NOT NULL
     OR NEW.token_reviewed_at IS NOT NULL
     OR NEW.token_review_note IS NOT NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'token approval state cannot be set during profile creation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_profile_token_approval_insert_trg ON public.profiles;
CREATE TRIGGER enforce_profile_token_approval_insert_trg
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_token_approval_insert();
