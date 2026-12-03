-- File a wallet change only while the signed-for wallet is still linked.
-- A change signature authorizes replacing one exact wallet. If an admin
-- approved another change in the meantime, filing this one would create a
-- request that can never be approved and that blocks new requests until an
-- admin rejects it.
--
-- Filing and approving take the same per-user lock first, so they run one
-- after the other: filing then sees the committed wallet, and the two can't
-- deadlock on the profile row and the one-pending-request index.

CREATE OR REPLACE FUNCTION public.file_wallet_change_request(
  _user_id uuid,
  _challenge_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_challenge public.wallet_verification_challenges%ROWTYPE;
  v_request_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('wallet_change:' || _user_id::text, 0));

  SELECT * INTO v_challenge
    FROM public.wallet_verification_challenges
   WHERE id = _challenge_id
     AND user_id = _user_id
     AND purpose = 'rhoze-wallet-change'
     AND consumed_at IS NOT NULL
     AND verified_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'wallet_change_invalid_challenge';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.profiles
     WHERE user_id = _user_id
       AND wallet_address = v_challenge.replaces_wallet
  ) THEN
    RAISE EXCEPTION 'wallet_change_wallet_changed';
  END IF;

  INSERT INTO public.wallet_change_requests (
    user_id, current_wallet, requested_wallet, verification_id, status
  )
  VALUES (
    _user_id, v_challenge.replaces_wallet, v_challenge.wallet_address,
    v_challenge.id, 'pending'
  )
  RETURNING id INTO v_request_id;

  UPDATE public.wallet_verification_challenges
     SET verified_at = now()
   WHERE id = _challenge_id;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.file_wallet_change_request(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.file_wallet_change_request(uuid, uuid)
  TO service_role;

-- Same as 20261024120000_lock_linked_wallets, plus the per-user lock taken
-- before the request row is locked.
CREATE OR REPLACE FUNCTION public.process_wallet_change(
  _request_id uuid,
  _approve boolean,
  _note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_user_id uuid;
  v_request public.wallet_change_requests%ROWTYPE;
BEGIN
  IF v_admin IS NULL OR NOT public.has_role(v_admin, 'admin') THEN
    RAISE EXCEPTION 'Access denied: admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT user_id INTO v_user_id
    FROM public.wallet_change_requests
   WHERE id = _request_id;
  IF FOUND THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('wallet_change:' || v_user_id::text, 0));
  END IF;

  SELECT * INTO v_request
    FROM public.wallet_change_requests
   WHERE id = _request_id AND status = 'pending'
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found or already processed';
  END IF;

  IF _approve THEN
    IF NOT EXISTS (
      SELECT 1
        FROM public.wallet_verification_challenges c
       WHERE c.id = v_request.verification_id
         AND c.user_id = v_request.user_id
         AND c.wallet_address = v_request.requested_wallet
         AND c.replaces_wallet = v_request.current_wallet
         AND c.purpose = 'rhoze-wallet-change'
         AND c.verified_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Requested wallet has not been verified by its owner';
    END IF;

    UPDATE public.profiles
       SET wallet_address = v_request.requested_wallet,
           wallet_locked = true,
           updated_at = now()
     WHERE user_id = v_request.user_id
       AND wallet_address = v_request.current_wallet;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Linked wallet changed since the request was made';
    END IF;

    UPDATE public.wallet_change_requests
       SET status = 'approved', processed_by = v_admin, processed_at = now(),
           admin_note = _note, updated_at = now()
     WHERE id = _request_id;
  ELSE
    UPDATE public.wallet_change_requests
       SET status = 'rejected', processed_by = v_admin, processed_at = now(),
           admin_note = _note, updated_at = now()
     WHERE id = _request_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.process_wallet_change(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_wallet_change(uuid, boolean, text) TO authenticated;
