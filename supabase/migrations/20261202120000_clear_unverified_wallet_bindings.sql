-- Clear wallet links that were never proven.
-- Before signed verification existed, WalletButton saved any connected wallet
-- to profiles.wallet_address without a signature, and
-- 20261024120000_lock_linked_wallets locked those links in place. Such an
-- account could never record a proof (the wallet is "already linked"), and
-- the one-wallet-per-account index kept the wallet's real owner from linking
-- it. A link now counts only if its wallet signed a link or change challenge;
-- every other link is cleared and its pending change request closed, so the
-- user verifies again from the Wallet menu.

CREATE OR REPLACE FUNCTION public.clear_unverified_wallet_bindings(
  _user_ids uuid[] DEFAULT NULL  -- NULL clears every account; tests pass their own users
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cleared integer;
BEGIN
  WITH unproven AS (
    SELECT p.user_id, p.wallet_address
      FROM public.profiles p
     WHERE COALESCE(p.wallet_address, '') <> ''
       AND (_user_ids IS NULL OR p.user_id = ANY (_user_ids))
       AND NOT EXISTS (
         SELECT 1
           FROM public.wallet_verification_challenges c
          WHERE c.user_id = p.user_id
            AND c.wallet_address = p.wallet_address
            AND c.purpose IN ('rhoze-wallet-verification', 'rhoze-wallet-change')
            AND c.verified_at IS NOT NULL
       )
  ),
  closed_requests AS (
    UPDATE public.wallet_change_requests r
       SET status = 'rejected',
           processed_at = now(),
           admin_note = 'Closed automatically: the linked wallet was never verified. Verify a wallet again from the Wallet menu.'
      FROM unproven u
     WHERE r.user_id = u.user_id
       AND r.status = 'pending'
  )
  UPDATE public.profiles p
     SET wallet_address = NULL,
         wallet_locked = false
    FROM unproven u
   WHERE p.user_id = u.user_id
     -- Never clear a wallet that was replaced by a verified one meanwhile.
     AND p.wallet_address = u.wallet_address;

  GET DIAGNOSTICS v_cleared = ROW_COUNT;
  RETURN v_cleared;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_unverified_wallet_bindings(uuid[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_unverified_wallet_bindings(uuid[])
  TO service_role;

SELECT public.clear_unverified_wallet_bindings();
