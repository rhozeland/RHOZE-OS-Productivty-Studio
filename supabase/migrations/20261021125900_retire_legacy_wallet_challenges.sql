-- Retire the earlier wallet challenge table where it was applied.
-- The original 20261130100000_secure_wallet_and_token_submission_verification
-- (merged to dev before the wallet verification work) created
-- wallet_verification_challenges with an `intent` column, plus
-- complete_wallet_verification. The wallet verification that shipped uses a
-- different challenge table (20261021130000_wallet_verification_challenges),
-- and its later migrations need that table's `purpose` column. On a database
-- that still has the earlier table, this removes it first so the shipped table
-- can be created. Other databases are unchanged.
--
-- What this costs on such a database: the earlier table also held the proofs
-- of every wallet linked through complete_wallet_verification. Without them,
-- 20261202120000_clear_unverified_wallet_bindings unlinks those wallets (and
-- their token grants stop counting), so each of those users verifies their
-- wallet once more from the Wallet menu.
--
-- Deploying: this sorts before migrations such a database has already run, so
-- apply it with `supabase db push --include-all`, together with
-- 20261021130000 and the other wallet migrations it is missing. It must run
-- while 20261021130000 is still pending, because that is what recreates the
-- table.

DO $$
BEGIN
  IF EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'wallet_verification_challenges'
          AND column_name = 'intent'
     )
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'wallet_verification_challenges'
          AND column_name = 'purpose'
     ) THEN
    DROP FUNCTION IF EXISTS public.complete_wallet_verification(uuid, uuid, text, text);
    DROP TABLE public.wallet_verification_challenges;
  END IF;
END
$$;
