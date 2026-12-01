CREATE TABLE public.wallet_verification_challenges (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_address text NOT NULL,
  intent text NOT NULL CHECK (intent IN ('link', 'change')),
  message text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_verification_challenge_expiration_after_creation
    CHECK (expires_at > created_at)
);

CREATE INDEX wallet_verification_challenges_expiry_idx
  ON public.wallet_verification_challenges (expires_at);

ALTER TABLE public.wallet_verification_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_verification_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.wallet_verification_challenges TO service_role;

CREATE OR REPLACE FUNCTION public.complete_wallet_verification(
  _challenge_id uuid,
  _user_id uuid,
  _wallet_address text,
  _intent text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_challenge public.wallet_verification_challenges%ROWTYPE;
  v_current_wallet text;
  v_now timestamptz;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service role only' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_challenge
    FROM public.wallet_verification_challenges
   WHERE id = _challenge_id
     AND user_id = _user_id
     AND wallet_address = _wallet_address
     AND intent = _intent
     AND consumed_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT wallet_address
    INTO v_current_wallet
    FROM public.profiles
   WHERE user_id = _user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_now := clock_timestamp();
  IF v_challenge.expires_at <= v_now THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(_wallet_address, 0));
  IF EXISTS (
    SELECT 1
      FROM public.profiles
     WHERE wallet_address = _wallet_address
       AND user_id <> _user_id
  ) THEN
    RETURN false;
  END IF;

  IF _intent = 'link' THEN
    IF v_current_wallet IS NOT NULL THEN
      RETURN false;
    END IF;

    UPDATE public.profiles
       SET wallet_address = _wallet_address,
           wallet_locked = true,
           updated_at = v_now
     WHERE user_id = _user_id;
  ELSIF _intent = 'change' THEN
    IF v_current_wallet IS NULL OR v_current_wallet = _wallet_address THEN
      RETURN false;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.wallet_change_requests
       WHERE user_id = _user_id
         AND status = 'pending'
    ) THEN
      RETURN false;
    END IF;

    INSERT INTO public.wallet_change_requests (
      user_id,
      current_wallet,
      requested_wallet,
      status
    ) VALUES (
      _user_id,
      v_current_wallet,
      _wallet_address,
      'pending'
    );
  ELSE
    RETURN false;
  END IF;

  UPDATE public.wallet_verification_challenges
     SET consumed_at = v_now
   WHERE id = _challenge_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_wallet_verification(uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_wallet_verification(uuid, uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_artist_token_submission()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.allow_artist_token_submission_cancel', 'on', true);

  UPDATE public.profiles
     SET token_mint_address = NULL,
         token_ticker = NULL,
         token_mint_address_pending = NULL,
         token_ticker_pending = NULL,
         token_submission_status = 'none',
         token_submitted_at = NULL,
         token_reviewed_at = clock_timestamp(),
         token_review_note = NULL
   WHERE user_id = auth.uid();

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_artist_token_submission()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_artist_token_submission()
  TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_token_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_jwt_claims json;
  v_changed_cols text;
BEGIN
  BEGIN
    v_jwt_claims := nullif(current_setting('request.jwt.claims', true), '')::json;
  EXCEPTION WHEN OTHERS THEN
    v_jwt_claims := NULL;
  END;

  IF auth.uid() IS NOT NULL THEN
    v_is_admin := public.has_role(auth.uid(), 'admin');
  END IF;

  IF v_is_admin THEN
    RETURN NEW;
  END IF;

  IF v_jwt_claims IS NOT NULL
     AND v_jwt_claims->>'role' = 'service_role'
     AND session_user = 'authenticator' THEN
    RETURN NEW;
  END IF;

  IF session_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF current_setting('app.allow_artist_token_submission_cancel', true) = 'on'
     AND auth.uid() IS NOT NULL
     AND auth.uid() = OLD.user_id
     AND NEW.token_mint_address IS NULL
     AND NEW.token_ticker IS NULL
     AND NEW.token_mint_address_pending IS NULL
     AND NEW.token_ticker_pending IS NULL
     AND NEW.token_submission_status = 'none'
     AND NEW.token_submitted_at IS NULL
     AND NEW.token_review_note IS NULL THEN
    RETURN NEW;
  END IF;

  IF (NEW.token_mint_address IS DISTINCT FROM OLD.token_mint_address)
     OR (NEW.token_ticker IS DISTINCT FROM OLD.token_ticker) THEN
    IF (NEW.token_mint_address IS NULL OR NEW.token_mint_address = '')
       AND (NEW.token_ticker IS NULL OR NEW.token_ticker = '') THEN
      NEW.token_mint_address_pending := NULL;
      NEW.token_ticker_pending := NULL;
      NEW.token_submission_status := 'none';
      NEW.token_submitted_at := NULL;
      NEW.token_reviewed_at := now();
      NEW.token_review_note := NULL;
      RETURN NEW;
    END IF;

    NEW.token_mint_address_pending := NEW.token_mint_address;
    NEW.token_ticker_pending := NEW.token_ticker;
    NEW.token_mint_address := OLD.token_mint_address;
    NEW.token_ticker := OLD.token_ticker;
    NEW.token_submission_status := 'pending';
    NEW.token_submitted_at := now();
    NEW.token_reviewed_at := NULL;
    NEW.token_review_note := NULL;
    RETURN NEW;
  END IF;

  IF (NEW.token_mint_address_pending IS DISTINCT FROM OLD.token_mint_address_pending)
     OR (NEW.token_ticker_pending IS DISTINCT FROM OLD.token_ticker_pending)
     OR (NEW.token_submission_status IS DISTINCT FROM OLD.token_submission_status)
     OR (NEW.token_submitted_at IS DISTINCT FROM OLD.token_submitted_at)
     OR (NEW.token_reviewed_at IS DISTINCT FROM OLD.token_reviewed_at)
     OR (NEW.token_review_note IS DISTINCT FROM OLD.token_review_note) THEN
    v_changed_cols := array_to_string(ARRAY[
      CASE WHEN NEW.token_mint_address_pending IS DISTINCT FROM OLD.token_mint_address_pending THEN 'token_mint_address_pending' END,
      CASE WHEN NEW.token_ticker_pending IS DISTINCT FROM OLD.token_ticker_pending THEN 'token_ticker_pending' END,
      CASE WHEN NEW.token_submission_status IS DISTINCT FROM OLD.token_submission_status THEN 'token_submission_status' END,
      CASE WHEN NEW.token_submitted_at IS DISTINCT FROM OLD.token_submitted_at THEN 'token_submitted_at' END,
      CASE WHEN NEW.token_reviewed_at IS DISTINCT FROM OLD.token_reviewed_at THEN 'token_reviewed_at' END,
      CASE WHEN NEW.token_review_note IS DISTINCT FROM OLD.token_review_note THEN 'token_review_note' END
    ], ', ');

    RAISE WARNING
      'enforce_token_approval: unauthorized protected-field mutation by uid %, columns %',
      auth.uid(),
      v_changed_cols;
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'token approval state cannot be modified directly';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_token_approval_trg ON public.profiles;
CREATE TRIGGER enforce_token_approval_trg
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_token_approval();
