-- Save a token grant only from a current snapshot.
-- verify-token-grant reads the creator's live mint and token generation, then
-- waits on Solana before saving the grant. If the token was revoked and
-- re-approved meanwhile, a plain upsert could replace a newer, valid grant
-- with one from the old generation. This saves the grant only while the
-- creator's live mint and generation, and the caller's linked wallet, still
-- match what was checked, and holds those rows until the write commits.

CREATE OR REPLACE FUNCTION public.record_token_grant(
  _user_id uuid,
  _creator_id uuid,
  _wallet_address text,
  _mint_address text,
  _token_generation bigint,
  _balance numeric,
  _expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM 1
    FROM public.profiles
   WHERE user_id = _creator_id
     AND token_mint_address = _mint_address
     AND token_generation = _token_generation
   FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM 1
    FROM public.profiles
   WHERE user_id = _user_id
     AND wallet_address = _wallet_address
   FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.creator_token_grants (
    user_id, creator_id, wallet_address, mint_address, token_generation,
    balance, expires_at, updated_at
  )
  VALUES (
    _user_id, _creator_id, _wallet_address, _mint_address, _token_generation,
    _balance, _expires_at, now()
  )
  ON CONFLICT (user_id, creator_id) DO UPDATE
     SET wallet_address   = EXCLUDED.wallet_address,
         mint_address     = EXCLUDED.mint_address,
         token_generation = EXCLUDED.token_generation,
         balance          = EXCLUDED.balance,
         expires_at       = EXCLUDED.expires_at,
         updated_at       = EXCLUDED.updated_at;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_token_grant(uuid, uuid, text, text, bigint, numeric, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_token_grant(uuid, uuid, text, text, bigint, numeric, timestamptz)
  TO service_role;
