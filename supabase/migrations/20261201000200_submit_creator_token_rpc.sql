-- Submit Creator Token RPC
-- US169 / Task #188 Increment 2A
-- Implements canonical creator token submission workflow per Docs/canonical-creator-token-data-model.md §6
-- and enforces invariants §12 (1-3).
--
-- Function contract:
-- public.submit_creator_token(p_mint_address text, p_ticker text, p_name text DEFAULT NULL)
-- RETURNS public.creator_tokens
--
-- Behavior:
-- 1. SECURITY DEFINER with explicit safe search_path, owned by postgres, grants to authenticated only.
-- 2. Requires authenticated caller; ownership is always auth.uid().
-- 3. Server-side validation:
--    - mint: trim; must match POSIX regex '^[1-9A-HJ-NP-Za-km-z]{32,64}$'
--    - reject mints ending in 'RHOZE' (simulated launchpad tokens)
--    - ticker: required; normalize to uppercase alphanumeric, 1..10 chars
--    - name: optional; trim; empty string → NULL; cap at 120 chars
-- 4. Lock ordering (deterministic, deadlock-safe):
--    a. FIRST lock ALL of the caller's token rows in deterministic `ORDER BY id` order
--       (the same convention shared with review_creator_token and set_primary_creator_token,
--       eliminating any ABBA deadlock window between the three state-changing RPCs).
--    b. Inspect the row with the submitted mint as a PLAIN read (no FOR UPDATE):
--       - other user's row → ERRCODE 42501 'mint address already submitted'
--         (deliberately WITHOUT taking a lock on a foreign row — a FOR UPDATE on another
--         user's row after locking our own rows is exactly the cross-user ABBA cycle
--         P4/P5 identified; the UNIQUE(mint_address) constraint remains the concurrency
--         backstop: a concurrent insert of the same mint hits the existing
--         unique_violation handlers on the UPDATE and INSERT paths,
--         'mint address already registered', 23505)
--       - own row, status='approved' → ERRCODE 22023 'token already approved'
--         (already covered by the user-wide lock, so the plain read is race-free)
--       - own row, status IN ('pending','rejected') → check if caller has a DIFFERENT open pending row;
--         if yes → ERRCODE 22023 'duplicate open submission: a pending submission already exists for this creator'
--         else → UPDATE this row (clearing approval/rejection metadata)
--    c. No mint match: find caller's oldest pending row FOR UPDATE (already held via the
--       user-wide lock; kept for clarity); if found, UPDATE it (with unique_violation handler)
--    d. Else INSERT (with unique_violation handler), RETURNING *.
-- 5. Never writes to profiles (mirror trigger handles approved+primary rows only).
--    Never creates simulated tokens (source is always 'submission').

CREATE OR REPLACE FUNCTION public.submit_creator_token(
    p_mint_address text,
    p_ticker text,
    p_name text DEFAULT NULL
)
RETURNS public.creator_tokens
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id UUID;
    v_mint text;
    v_ticker text;
    v_name text;
    v_row public.creator_tokens%ROWTYPE;
    v_existing_row public.creator_tokens%ROWTYPE;
    v_oldest_pending_id UUID;
    v_has_different_pending BOOLEAN;
BEGIN
    -- 1. Authentication check
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'authentication required'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Validate and normalize mint address
    IF p_mint_address IS NULL THEN
        RAISE EXCEPTION 'mint address is required'
            USING ERRCODE = '22023';
    END IF;

    v_mint := trim(p_mint_address);

    -- Reject simulated launchpad tokens (ending in 'RHOZE')
    -- Checked BEFORE the base58 regex: RHOZE vanity mints contain 'O',
    -- which is not base58, so the suffix check must come first.
    IF v_mint LIKE '%RHOZE' THEN
        RAISE EXCEPTION 'simulated launchpad mints cannot be submitted'
            USING ERRCODE = '22023';
    END IF;

    -- Validate mint format: base58-like charset, 32-64 chars
    IF NOT v_mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,64}$' THEN
        RAISE EXCEPTION 'invalid mint address'
            USING ERRCODE = '22023';
    END IF;

    -- 3. Validate and normalize ticker
    IF p_ticker IS NULL THEN
        RAISE EXCEPTION 'ticker is required'
            USING ERRCODE = '22023';
    END IF;

    v_ticker := upper(regexp_replace(trim(p_ticker), '[^A-Za-z0-9]', '', 'g'));

    IF v_ticker IS NULL OR v_ticker = '' OR length(v_ticker) > 10 THEN
        RAISE EXCEPTION 'invalid ticker'
            USING ERRCODE = '22023';
    END IF;

    -- 4. Validate and normalize name
    IF p_name IS NOT NULL THEN
        v_name := trim(p_name);
        IF v_name = '' THEN
            v_name := NULL;
        ELSIF length(v_name) > 120 THEN
            RAISE EXCEPTION 'invalid name'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    -- Deterministic full-lock: take the common lock convention shared with
    -- review_creator_token and set_primary_creator_token — lock ALL of the
    -- caller's token rows in `ORDER BY id` order BEFORE any per-row read, so
    -- concurrent calls by the same creator can never deadlock (ABBA-free).
    PERFORM 1 FROM public.creator_tokens WHERE user_id = v_user_id ORDER BY id FOR UPDATE;

    -- 5a. Inspect row with the submitted mint (plain read, no FOR UPDATE):
    --     (a) if the mint row belongs to the caller it is already locked by the
    --         user-wide lock above;
    --     (b) if it belongs to ANOTHER user, we must reject with 42501 WITHOUT
    --         taking a lock on their row — a FOR UPDATE on a foreign row after
    --         locking own rows is exactly the cross-user ABBA cycle P4/P5
    --         identified. UNIQUE(mint_address) remains the concurrency backstop:
    --         a concurrent insert of the same mint by another transaction hits
    --         the existing unique_violation handlers below.
    SELECT * INTO v_existing_row
    FROM public.creator_tokens
    WHERE mint_address = v_mint;

    IF FOUND THEN
        -- other user's row
        IF v_existing_row.user_id != v_user_id THEN
            RAISE EXCEPTION 'mint address already submitted'
                USING ERRCODE = '42501';
        END IF;

        -- own row, status='approved'
        IF v_existing_row.status = 'approved' THEN
            RAISE EXCEPTION 'token already approved'
                USING ERRCODE = '22023';
        END IF;

        -- own row, status IN ('pending','rejected')
        IF v_existing_row.status IN ('pending', 'rejected') THEN
            -- Check if caller has a DIFFERENT open pending row.
            -- EXISTS + FOR UPDATE inside the subquery: FOR UPDATE cannot be
            -- used directly with aggregates, so COUNT(*) is not an option here.
            -- The FOR UPDATE is redundant-but-harmless: those rows are already
            -- locked by the user-wide deterministic lock above.
            SELECT EXISTS (
                SELECT 1
                FROM public.creator_tokens
                WHERE user_id = v_user_id
                  AND status = 'pending'
                  AND id <> v_existing_row.id
                FOR UPDATE
            ) INTO v_has_different_pending;

            IF v_has_different_pending THEN
                RAISE EXCEPTION 'duplicate open submission: a pending submission already exists for this creator'
                    USING ERRCODE = '22023';
            END IF;

            -- Overwrite this row (unique_violation backstop for concurrency)
            BEGIN
                UPDATE public.creator_tokens
                SET
                    mint_address = v_mint,
                    ticker = v_ticker,
                    name = v_name,
                    status = 'pending',
                    source = 'submission',
                    is_primary = false,
                    approved_at = NULL,
                    approved_by = NULL,
                    reject_reason = NULL,
                    updated_at = now()
                WHERE id = v_existing_row.id
                RETURNING * INTO v_row;

                RETURN v_row;
            EXCEPTION WHEN unique_violation THEN
                RAISE EXCEPTION 'mint address already registered'
                    USING ERRCODE = '23505';
            END;
        END IF;
    END IF;

    -- 5b. No mint match: find caller's oldest pending row
    -- (the FOR UPDATE is already-held via the user-wide deterministic lock; kept for clarity)
    SELECT id INTO v_oldest_pending_id
    FROM public.creator_tokens
    WHERE user_id = v_user_id
      AND status = 'pending'
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    IF v_oldest_pending_id IS NOT NULL THEN
        -- Reuse oldest pending row (unique_violation backstop: the new mint
        -- could be concurrently inserted by another transaction)
        BEGIN
            UPDATE public.creator_tokens
            SET
                mint_address = v_mint,
                ticker = v_ticker,
                name = v_name,
                status = 'pending',
                source = 'submission',
                is_primary = false,
                approved_at = NULL,
                approved_by = NULL,
                reject_reason = NULL,
                updated_at = now()
            WHERE id = v_oldest_pending_id
            RETURNING * INTO v_row;

            RETURN v_row;
        EXCEPTION WHEN unique_violation THEN
            RAISE EXCEPTION 'mint address already registered'
                USING ERRCODE = '23505';
        END;
    END IF;

    -- 5c. INSERT new row (unique_violation backstop for concurrent
    -- first-time submissions of the same mint)
    BEGIN
        INSERT INTO public.creator_tokens (
            user_id,
            mint_address,
            ticker,
            name,
            is_primary,
            status,
            source
        ) VALUES (
            v_user_id,
            v_mint,
            v_ticker,
            v_name,
            false,
            'pending',
            'submission'
        ) RETURNING * INTO v_row;

        RETURN v_row;
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'mint address already registered'
            USING ERRCODE = '23505';
    END;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_creator_token(text, text, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_creator_token(text, text, text)
TO authenticated;

ALTER FUNCTION public.submit_creator_token(text, text, text)
OWNER TO postgres;