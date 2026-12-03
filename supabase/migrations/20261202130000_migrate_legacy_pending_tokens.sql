-- US169/Task#188 Increment 2B: Migrate legacy pending token submissions from profiles shadow columns to creator_tokens.
--
-- Legacy source: public.profiles columns (token_mint_address_pending, token_ticker_pending, token_submission_status='pending', token_submitted_at).
-- Target: public.creator_tokens with source='backfill' (real provenance, still auto-promotion-eligible per review_creator_token 20261201000000).
-- Mapping:
--   user_id ← profiles.user_id
--   mint_address ← btrim(token_mint_address_pending)
--   ticker ← upper(regexp_replace(btrim(coalesce(token_ticker_pending,'')), '[^A-Za-z0-9]', '', 'g'))
--   name ← NULL
--   status ← 'pending'
--   source ← 'backfill'
--   is_primary ← false
--   created_at/updated_at ← COALESCE(token_submitted_at, now())
--   approved_at/approved_by/reject_reason ← NULL
--
-- Eligibility: token_submission_status='pending' AND token_mint_address_pending non-null/non-blank after trim.
-- Conflict policy:
--   - Duplicate mint addresses across creators are allowed while pending/rejected.
--   - Skip if the mint is already approved for another creator.
--   - Skip if this creator already has another open pending row.-- Idempotency: already-migrated rows (same user+mint+pending) are counted but not re-inserted.
-- Profiles pending columns are intentionally left intact (legacy workflow stays live until Increment 2C/4).

CREATE OR REPLACE FUNCTION public.migrate_legacy_pending_tokens(
    p_dry_run boolean DEFAULT false
)
RETURNS TABLE(
    eligible bigint,
    migrated bigint,
    already_migrated bigint,
    conflicts bigint,
    invalid bigint,
    failures bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_eligible bigint := 0;
    v_migrated bigint := 0;
    v_already_migrated bigint := 0;
    v_conflicts bigint := 0;
    v_invalid bigint := 0;
    v_failures bigint := 0;
    v_mint text;
    v_ticker text;
    v_user_id uuid;
    v_profile_id uuid;
    v_existing_mint_count bigint;
    v_existing_pending_count bigint;
BEGIN
    -- Lock candidate profiles deterministically to avoid deadlocks
    FOR v_profile_id, v_user_id IN
        SELECT id, user_id
        FROM public.profiles
        WHERE token_submission_status = 'pending'
          AND token_mint_address_pending IS NOT NULL
          AND btrim(token_mint_address_pending) <> ''
        ORDER BY user_id
        FOR UPDATE
    LOOP
        v_eligible := v_eligible + 1;
        v_mint := btrim((SELECT token_mint_address_pending FROM public.profiles WHERE id = v_profile_id));
        v_ticker := upper(regexp_replace(btrim(coalesce((SELECT token_ticker_pending FROM public.profiles WHERE id = v_profile_id), '')), '[^A-Za-z0-9]', '', 'g'));

        -- Classify INVALID
        IF v_mint !~ '^[1-9A-HJ-NP-Za-km-z]{32,64}$'
           OR v_mint LIKE '%RHOZE'
           OR v_ticker = ''
           OR length(v_ticker) > 10 THEN
            v_invalid := v_invalid + 1;
            CONTINUE;
        END IF;

        -- Classify ALREADY_MIGRATED: same user+mint+pending
        SELECT COUNT(*) INTO v_existing_mint_count
        FROM public.creator_tokens
        WHERE user_id = v_user_id
          AND mint_address = v_mint
          AND status = 'pending';
        IF v_existing_mint_count > 0 THEN
            v_already_migrated := v_already_migrated + 1;
            CONTINUE;
        END IF;

       -- Classify CONFLICT: mint is already APPROVED for another creator.
        -- Duplicate mint addresses are allowed across creators while pending/rejected.
        SELECT COUNT(*) INTO v_existing_mint_count
        FROM public.creator_tokens
        WHERE mint_address = v_mint
        AND user_id <> v_user_id
        AND status = 'approved';

        IF v_existing_mint_count > 0 THEN
            v_conflicts := v_conflicts + 1;
            CONTINUE;
        END IF;

        -- Classify CONFLICT: creator already has another open pending row
        SELECT COUNT(*) INTO v_existing_pending_count
        FROM public.creator_tokens
        WHERE user_id = v_user_id
          AND status = 'pending';
        IF v_existing_pending_count > 0 THEN
            v_conflicts := v_conflicts + 1;
            CONTINUE;
        END IF;

        -- MIGRATE (if not dry-run)
        IF NOT p_dry_run THEN
            BEGIN
                INSERT INTO public.creator_tokens (
                    user_id, mint_address, ticker, name, is_primary, status, source,
                    created_at, updated_at, approved_at, approved_by, reject_reason
                ) VALUES (
                    v_user_id, v_mint, v_ticker, NULL, false, 'pending', 'backfill',
                    COALESCE((SELECT token_submitted_at FROM public.profiles WHERE id = v_profile_id), now()),
                    COALESCE((SELECT token_submitted_at FROM public.profiles WHERE id = v_profile_id), now()),
                    NULL, NULL, NULL
                );
                v_migrated := v_migrated + 1;
            EXCEPTION
                WHEN unique_violation THEN
                    v_conflicts := v_conflicts + 1;
                WHEN OTHERS THEN
                    v_failures := v_failures + 1;
                    RAISE WARNING 'migrate_legacy_pending_tokens: row migration failed (SQLSTATE %)', SQLSTATE;
            END;
        ELSE
            v_migrated := v_migrated + 1; -- Count what would be migrated
        END IF;
    END LOOP;

    RETURN QUERY SELECT v_eligible, v_migrated, v_already_migrated, v_conflicts, v_invalid, v_failures;
END;
$function$;

-- Set ownership and permissions
ALTER FUNCTION public.migrate_legacy_pending_tokens(boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.migrate_legacy_pending_tokens(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.migrate_legacy_pending_tokens(boolean) TO service_role;

-- Unconditional invocation to apply the migration automatically
SELECT * FROM public.migrate_legacy_pending_tokens(false);
