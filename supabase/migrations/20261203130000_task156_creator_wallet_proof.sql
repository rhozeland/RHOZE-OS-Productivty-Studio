-- Task156: bind automatic creator-token approval to a verified, single-use
-- creator-wallet challenge. Existing claims are deliberately left untouched;
-- NULL proof columns mean that this migration did not fabricate proof.

ALTER TABLE public.artist_mint_verification_challenges
  ADD COLUMN IF NOT EXISTS creator_token_id uuid
    REFERENCES public.creator_tokens(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS token_name text,
  ADD COLUMN IF NOT EXISTS token_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS legacy_profile_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS profile_pending_mint text,
  ADD COLUMN IF NOT EXISTS profile_pending_ticker text,
  ADD COLUMN IF NOT EXISTS profile_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS signature_verified_at timestamptz;

ALTER TABLE public.creator_tokens
  ADD COLUMN IF NOT EXISTS verification_challenge_id uuid,
  ADD COLUMN IF NOT EXISTS verified_creator_wallet text,
  ADD COLUMN IF NOT EXISTS wallet_verified_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.creator_tokens'::regclass
       AND conname = 'creator_tokens_wallet_proof_complete'
  ) THEN
    ALTER TABLE public.creator_tokens
      ADD CONSTRAINT creator_tokens_wallet_proof_complete CHECK (
        (verification_challenge_id IS NULL
          AND verified_creator_wallet IS NULL
          AND wallet_verified_at IS NULL)
        OR
        (verification_challenge_id IS NOT NULL
          AND verified_creator_wallet IS NOT NULL
          AND wallet_verified_at IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.artist_mint_verification_challenges'::regclass
       AND conname = 'artist_mint_challenge_verification_timestamp'
  ) THEN
    ALTER TABLE public.artist_mint_verification_challenges
      ADD CONSTRAINT artist_mint_challenge_verification_timestamp CHECK (
        signature_verified_at IS NULL
        OR (consumed_at IS NOT NULL AND signature_verified_at = consumed_at)
      );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS creator_tokens_verification_challenge_uidx
  ON public.creator_tokens (verification_challenge_id)
  WHERE verification_challenge_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS artist_mint_challenges_creator_token_idx
  ON public.artist_mint_verification_challenges
     (creator_token_id, user_id, expires_at);

-- This trigger is the final database boundary for entering approved status.
-- A transaction marker is necessary for the trusted RPC, but is not sufficient:
-- the locked challenge must also match the OLD pending row and carry the same
-- consumed/signature-verified timestamp.
CREATE OR REPLACE FUNCTION public.require_verified_creator_token_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_marker text := current_setting('rhoze.task156_creator_approval_challenge', true);
  v_trusted_context boolean := false;
  v_valid_challenge boolean := false;
  v_proof_changed boolean := false;
BEGIN
  -- Direct database maintenance and forward migrations retain their established
  -- role; application requests must use the verified approval RPC.
  IF session_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'approved'
       OR NEW.verification_challenge_id IS NOT NULL
       OR NEW.verified_creator_wallet IS NOT NULL
       OR NEW.wallet_verified_at IS NOT NULL THEN
      RAISE EXCEPTION 'wallet_verification_required'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  v_proof_changed :=
       NEW.verification_challenge_id IS DISTINCT FROM OLD.verification_challenge_id
    OR NEW.verified_creator_wallet IS DISTINCT FROM OLD.verified_creator_wallet
    OR NEW.wallet_verified_at IS DISTINCT FROM OLD.wallet_verified_at;

  -- A proof remains bound to the approved identity. Primary selection may
  -- change, but the account, mint, ticker, and name cannot be rewritten under
  -- an existing approval proof.
  IF OLD.status = 'approved'
     AND OLD.verification_challenge_id IS NOT NULL
     AND NEW.status = 'approved'
     AND (NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.mint_address IS DISTINCT FROM OLD.mint_address
       OR NEW.ticker IS DISTINCT FROM OLD.ticker
       OR NEW.name IS DISTINCT FROM OLD.name) THEN
    RAISE EXCEPTION 'verified_creator_token_identity_immutable'
      USING ERRCODE = '42501';
  END IF;

  -- A token returned to pending status is a new claim. Retire the old proof
  -- link so the next approval must consume a fresh challenge.
  IF NEW.status = 'pending'
     AND OLD.verification_challenge_id IS NOT NULL THEN
    NEW.verification_challenge_id := NULL;
    NEW.verified_creator_wallet := NULL;
    NEW.wallet_verified_at := NULL;
    v_proof_changed := true;
  END IF;

  -- Clearing evidence while pending cannot authorize an approval.
  IF v_proof_changed
     AND NEW.status = 'pending'
     AND NEW.verification_challenge_id IS NULL
     AND NEW.verified_creator_wallet IS NULL
     AND NEW.wallet_verified_at IS NULL THEN
    RETURN NEW;
  END IF;

  v_trusted_context := current_user = 'postgres'
    AND session_user = 'authenticator'
    AND auth.role() = 'service_role'
    AND v_marker IS NOT NULL
    AND v_marker = NEW.verification_challenge_id::text;

  IF v_trusted_context
     AND OLD.status = 'pending'
     AND NEW.user_id = OLD.user_id
     AND NEW.mint_address = OLD.mint_address
     AND NEW.ticker IS NOT DISTINCT FROM OLD.ticker
     AND NEW.name IS NOT DISTINCT FROM OLD.name THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.artist_mint_verification_challenges c
       WHERE c.id = NEW.verification_challenge_id
         AND c.creator_token_id = OLD.id
         AND c.user_id = OLD.user_id
         AND c.mint_address = OLD.mint_address
         AND c.token_ticker IS NOT DISTINCT FROM OLD.ticker
         AND c.token_name IS NOT DISTINCT FROM OLD.name
         AND c.token_updated_at IS NOT DISTINCT FROM OLD.updated_at
         AND c.creator_wallet = NEW.verified_creator_wallet
         AND c.signature_verified_at IS NOT NULL
         AND c.consumed_at = c.signature_verified_at
         AND c.signature_verified_at = NEW.wallet_verified_at
         AND c.expires_at > c.signature_verified_at
    ) INTO v_valid_challenge;
  END IF;

  IF v_proof_changed AND NOT v_valid_challenge THEN
    RAISE EXCEPTION 'wallet_verification_required'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved'
     AND NOT v_valid_challenge THEN
    RAISE EXCEPTION 'wallet_verification_required'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.require_verified_creator_token_approval()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS creator_tokens_require_verified_approval
  ON public.creator_tokens;
CREATE TRIGGER creator_tokens_require_verified_approval
  BEFORE INSERT OR UPDATE ON public.creator_tokens
  FOR EACH ROW
  EXECUTE FUNCTION public.require_verified_creator_token_approval();

-- Admin/service-role bypass branches in enforce_token_approval are preserved,
-- but they cannot use direct profile writes to create or replace a live claim.
-- A nested mirror remains valid only when it matches the approved primary row.
CREATE OR REPLACE FUNCTION public.guard_profile_creator_token_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_admin boolean := false;
  v_is_service_role boolean := false;
  v_live_changed boolean := false;
  v_legacy_finalize boolean := false;
  v_finalize_marker text := current_setting('rhoze.task156_legacy_profile_finalize_challenge', true);
BEGIN
  IF session_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    v_is_admin := public.has_role(auth.uid(), 'admin');
  END IF;
  v_is_service_role := auth.role() = 'service_role'
    AND session_user = 'authenticator';

  IF NEW.token_submission_status = 'approved'
     AND OLD.token_submission_status IS DISTINCT FROM 'approved' THEN
    v_legacy_finalize := current_user = 'postgres'
      AND session_user = 'authenticator'
      AND auth.role() = 'service_role'
      AND v_finalize_marker IS NOT NULL
      AND v_finalize_marker <> ''
      AND pg_catalog.pg_trigger_depth() = 1
      AND OLD.token_submission_status = 'pending'
      AND NEW.token_mint_address_pending IS NULL
      AND NEW.token_ticker_pending IS NULL
      AND NEW.token_submitted_at IS NOT DISTINCT FROM OLD.token_submitted_at
      AND NEW.token_review_note IS NULL
      AND EXISTS (
        SELECT 1
          FROM public.artist_mint_verification_challenges c
          JOIN public.creator_tokens ct
            ON ct.id = c.creator_token_id
           AND ct.user_id = c.user_id
         WHERE c.id::text = v_finalize_marker
           AND c.user_id = OLD.user_id
           AND c.legacy_profile_pending
           AND c.profile_pending_mint IS NOT DISTINCT FROM OLD.token_mint_address_pending
           AND c.profile_pending_ticker IS NOT DISTINCT FROM OLD.token_ticker_pending
           AND c.profile_submitted_at IS NOT DISTINCT FROM OLD.token_submitted_at
           AND c.mint_address IS NOT DISTINCT FROM OLD.token_mint_address_pending
           AND c.token_ticker IS NOT DISTINCT FROM OLD.token_ticker_pending
           AND c.consumed_at IS NOT NULL
           AND c.consumed_at = c.signature_verified_at
           AND c.signature_verified_at = NEW.token_reviewed_at
           AND c.expires_at > c.signature_verified_at
           AND ct.status = 'approved'
           AND ct.is_primary
           AND ct.mint_address IS NOT DISTINCT FROM NEW.token_mint_address
           AND ct.ticker IS NOT DISTINCT FROM NEW.token_ticker
           AND ct.verification_challenge_id = c.id
           AND ct.verified_creator_wallet = c.creator_wallet
           AND ct.wallet_verified_at = c.signature_verified_at
      );

    IF NOT v_legacy_finalize THEN
      RAISE EXCEPTION 'wallet_verification_required'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  v_live_changed :=
       NEW.token_mint_address IS DISTINCT FROM OLD.token_mint_address
    OR NEW.token_ticker IS DISTINCT FROM OLD.token_ticker;

  IF v_live_changed AND (v_is_admin OR v_is_service_role) THEN
    IF pg_catalog.pg_trigger_depth() >= 2
       AND EXISTS (
         SELECT 1
           FROM public.creator_tokens ct
          WHERE ct.user_id = NEW.user_id
            AND ct.is_primary = true
            AND ct.status = 'approved'
            AND ct.mint_address = NEW.token_mint_address
            AND ct.ticker = NEW.token_ticker
       ) THEN
      RETURN NEW;
    END IF;

    -- Retain the existing clear/cancellation behavior. A clear cannot create
    -- an approved claim; non-empty live values must come from the CT mirror.
    IF (NEW.token_mint_address IS NULL OR NEW.token_mint_address = '')
       AND (NEW.token_ticker IS NULL OR NEW.token_ticker = '') THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'profile token claims must come from verified creator_tokens'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.guard_profile_creator_token_approval() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.guard_profile_creator_token_approval()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS profiles_guard_creator_token_approval
  ON public.profiles;
CREATE TRIGGER profiles_guard_creator_token_approval
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_creator_token_approval();

-- Service-only transaction used only after the Edge Function has verified the
-- signature. It locks challenge, creator rows, target row, profile, and wallet
-- proof; rechecks expiry after waiting; consumes and approves atomically. An
-- exact matching legacy profile submission is finalized only when this row
-- becomes canonical primary.
CREATE OR REPLACE FUNCTION public.approve_verified_creator_token(
  _challenge_id uuid,
  _user_id uuid
) RETURNS TABLE (
  creator_token_id uuid,
  mint_address text,
  ticker text,
  approved_at timestamptz,
  is_primary boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_challenge public.artist_mint_verification_challenges%ROWTYPE;
  v_token public.creator_tokens%ROWTYPE;
  v_wallet text;
  v_profile_pending_mint text;
  v_profile_pending_ticker text;
  v_profile_status text;
  v_profile_submitted_at timestamptz;
  v_profile_live_mint text;
  v_profile_live_ticker text;
  v_wallet_locked boolean;
  v_artist_name text;
  v_has_primary boolean;
  v_is_primary boolean;
  v_token_found boolean;
  v_profile_found boolean;
  v_wallet_proof_found boolean;
  v_approved_at timestamptz;
  v_previous_marker text;
  v_previous_finalize_marker text;
  v_token_updated boolean;
  v_profile_rows integer;
  v_constraint_name text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service role only' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_challenge
    FROM public.artist_mint_verification_challenges c
   WHERE c.id = _challenge_id
     AND c.user_id = _user_id
   FOR UPDATE;

  IF NOT FOUND
     OR v_challenge.creator_token_id IS NULL
     OR v_challenge.token_updated_at IS NULL THEN
    RETURN;
  END IF;

  IF v_challenge.consumed_at IS NOT NULL
     OR v_challenge.signature_verified_at IS NOT NULL THEN
    RAISE EXCEPTION 'creator_token_challenge_reused'
      USING ERRCODE = '22023';
  END IF;

  -- Match the deterministic lock order used by submission/review/primary RPCs.
  PERFORM 1
    FROM public.creator_tokens ct
   WHERE ct.user_id = _user_id
   ORDER BY ct.id
   FOR UPDATE;

  SELECT *
    INTO v_token
    FROM public.creator_tokens ct
   WHERE ct.id = v_challenge.creator_token_id
     AND ct.user_id = _user_id
   FOR UPDATE;
  v_token_found := FOUND;

  SELECT p.wallet_address,
         p.wallet_locked,
         p.token_mint_address_pending,
         p.token_ticker_pending,
         p.token_submission_status,
         p.token_submitted_at,
         p.token_mint_address,
         p.token_ticker,
         COALESCE(p.display_name, p.username, 'An artist')
    INTO v_wallet,
         v_wallet_locked,
         v_profile_pending_mint,
         v_profile_pending_ticker,
         v_profile_status,
         v_profile_submitted_at,
         v_profile_live_mint,
         v_profile_live_ticker,
         v_artist_name
    FROM public.profiles p
   WHERE p.user_id = _user_id
   FOR UPDATE;
  v_profile_found := FOUND;

  PERFORM w.id
    FROM public.wallet_verification_challenges w
   WHERE w.user_id = _user_id
     AND w.wallet_address = v_challenge.creator_wallet
     AND w.purpose IN ('rhoze-wallet-verification', 'rhoze-wallet-change')
     AND w.verified_at IS NOT NULL
   ORDER BY w.verified_at DESC, w.id
   LIMIT 1
   FOR SHARE;
  v_wallet_proof_found := FOUND;

  -- Capture time only after all account, token, profile, and wallet-proof
  -- locks are held; waiting on any of them must not extend the challenge.
  v_approved_at := clock_timestamp();
  IF v_challenge.expires_at <= v_approved_at THEN
    RAISE EXCEPTION 'creator_token_challenge_expired'
      USING ERRCODE = '22023';
  END IF;

  IF NOT v_token_found
     OR NOT v_profile_found
     OR v_token.status IS DISTINCT FROM 'pending'
     OR v_token.mint_address IS DISTINCT FROM v_challenge.mint_address
     OR v_token.ticker IS DISTINCT FROM v_challenge.token_ticker
     OR v_token.name IS DISTINCT FROM v_challenge.token_name
     OR v_token.updated_at IS DISTINCT FROM v_challenge.token_updated_at
     OR v_token.source IS NULL
     OR v_token.source NOT IN ('submission', 'backfill', 'external') THEN
    RETURN;
  END IF;

  IF v_wallet IS DISTINCT FROM v_challenge.creator_wallet
     OR v_wallet_locked IS DISTINCT FROM true
     OR NOT v_wallet_proof_found THEN
    RAISE EXCEPTION 'creator_wallet_binding_unverified'
      USING ERRCODE = '42501';
  END IF;

  IF v_challenge.legacy_profile_pending
     AND (v_profile_status IS DISTINCT FROM 'pending'
       OR v_profile_pending_mint IS DISTINCT FROM v_challenge.profile_pending_mint
       OR v_profile_pending_ticker IS DISTINCT FROM v_challenge.profile_pending_ticker
       OR v_profile_submitted_at IS DISTINCT FROM v_challenge.profile_submitted_at
       OR v_profile_pending_mint IS DISTINCT FROM v_challenge.mint_address) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.creator_tokens other_claim
     WHERE other_claim.mint_address = v_token.mint_address
       AND other_claim.status = 'approved'
       AND other_claim.user_id <> _user_id
  ) THEN
    RAISE EXCEPTION 'mint_already_claimed'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.creator_tokens primary_token
     WHERE primary_token.user_id = _user_id
       AND primary_token.id <> v_token.id
       AND primary_token.status = 'approved'
       AND primary_token.is_primary = true
  ) INTO v_has_primary;

  v_is_primary := NOT v_has_primary
    AND (
      (NULLIF(v_profile_live_mint, '') IS NULL
       AND NULLIF(v_profile_live_ticker, '') IS NULL)
      OR (v_profile_live_mint IS NOT DISTINCT FROM v_token.mint_address
       AND v_profile_live_ticker IS NOT DISTINCT FROM v_token.ticker)
    );

  UPDATE public.artist_mint_verification_challenges
     SET consumed_at = v_approved_at,
         signature_verified_at = v_approved_at
   WHERE id = v_challenge.id
     AND user_id = _user_id
     AND consumed_at IS NULL
     AND signature_verified_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'creator_token_challenge_reused'
      USING ERRCODE = '22023';
  END IF;

  v_previous_marker := current_setting('rhoze.task156_creator_approval_challenge', true);
  PERFORM set_config(
    'rhoze.task156_creator_approval_challenge',
    v_challenge.id::text,
    true
  );

  UPDATE public.creator_tokens ct
     SET status = 'approved',
         approved_at = v_approved_at,
         approved_by = NULL,
         reject_reason = NULL,
         is_primary = v_is_primary,
         verification_challenge_id = v_challenge.id,
         verified_creator_wallet = v_challenge.creator_wallet,
         wallet_verified_at = v_approved_at
   WHERE ct.id = v_token.id
     AND ct.user_id = _user_id
     AND ct.status = 'pending'
  RETURNING ct.* INTO v_token;
  v_token_updated := FOUND;

  PERFORM set_config(
    'rhoze.task156_creator_approval_challenge',
    COALESCE(v_previous_marker, ''),
    true
  );

  IF NOT v_token_updated THEN
    RAISE EXCEPTION 'creator_token_approval_update_failed'
      USING ERRCODE = '40001';
  END IF;

  IF v_token.status IS DISTINCT FROM 'approved'
     OR v_token.verification_challenge_id IS DISTINCT FROM v_challenge.id
     OR v_token.wallet_verified_at IS DISTINCT FROM v_approved_at THEN
    RAISE EXCEPTION 'creator_token_approval_update_failed'
      USING ERRCODE = '40001';
  END IF;

  IF v_challenge.legacy_profile_pending AND v_is_primary THEN
    v_previous_finalize_marker := current_setting(
      'rhoze.task156_legacy_profile_finalize_challenge',
      true
    );
    PERFORM set_config(
      'rhoze.task156_legacy_profile_finalize_challenge',
      v_challenge.id::text,
      true
    );

    UPDATE public.profiles p
       SET token_mint_address_pending = NULL,
           token_ticker_pending = NULL,
           token_submission_status = 'approved',
           token_reviewed_at = v_approved_at,
           token_review_note = NULL
     WHERE p.user_id = _user_id
       AND p.token_submission_status = 'pending'
       AND p.token_mint_address_pending IS NOT DISTINCT FROM v_challenge.profile_pending_mint
       AND p.token_ticker_pending IS NOT DISTINCT FROM v_challenge.profile_pending_ticker
       AND p.token_submitted_at IS NOT DISTINCT FROM v_challenge.profile_submitted_at
       AND p.token_mint_address IS NOT DISTINCT FROM v_token.mint_address
       AND p.token_ticker IS NOT DISTINCT FROM v_token.ticker;
    GET DIAGNOSTICS v_profile_rows = ROW_COUNT;

    PERFORM set_config(
      'rhoze.task156_legacy_profile_finalize_challenge',
      COALESCE(v_previous_finalize_marker, ''),
      true
    );

    IF v_profile_rows <> 1 THEN
      RAISE EXCEPTION 'creator_token_legacy_profile_finalize_failed'
        USING ERRCODE = '40001';
    END IF;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  SELECT DISTINCT pc.user_id,
         'coin_launched',
         v_artist_name || ' just launched ' || COALESCE('$' || v_token.ticker, 'a coin'),
         'You backed their release early — be one of the first to trade it on pump.fun.',
         '/profiles/' || _user_id
    FROM public.project_cheers pc
    JOIN public.projects p ON p.id = pc.project_id
   WHERE p.user_id = _user_id
     AND p.is_public = true
     AND pc.user_id <> _user_id;

  RETURN QUERY
  SELECT v_token.id, v_token.mint_address, v_token.ticker, v_approved_at, v_token.is_primary;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_constraint_name = CONSTRAINT_NAME;
    IF v_constraint_name = 'creator_tokens_one_approved_per_mint' THEN
      RAISE EXCEPTION 'mint_already_claimed'
        USING ERRCODE = '23505';
    END IF;
    RAISE;
END;
$$;

ALTER FUNCTION public.approve_verified_creator_token(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.approve_verified_creator_token(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_verified_creator_token(uuid, uuid)
  TO service_role;

-- Retire the old profile-only approval entry point. The verifier now calls the
-- canonical creator-token RPC above; keeping a hard failure prevents stale
-- server callers from approving profile fields without a CT proof record.
CREATE OR REPLACE FUNCTION public.approve_verified_artist_token_submission(
  _challenge_id uuid,
  _user_id uuid
) RETURNS TABLE (
  mint_address text,
  ticker text,
  approved_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service role only' USING ERRCODE = '42501';
  END IF;

  RAISE EXCEPTION 'legacy_profile_approval_disabled: use approve_verified_creator_token'
    USING ERRCODE = '42501';
END;
$$;

ALTER FUNCTION public.approve_verified_artist_token_submission(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.approve_verified_artist_token_submission(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.approve_verified_creator_token(uuid, uuid) IS
  'Task156: service-only automatic creator-token approval after the Edge verifier validates a single-use creator-wallet signature challenge.';

