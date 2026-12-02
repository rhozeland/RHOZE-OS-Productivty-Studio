-- US169 / Task #188 Increment 2A: canonical primary-token selection RPC
--
-- Why demote-then-promote (two ordered UPDATE statements):
--   The partial unique index creator_tokens_one_primary_per_user (ON user_id WHERE is_primary = true)
--   is NON-deferrable. PostgreSQL checks uniqueness immediately as each updated row version enters the index.
--   Within a single multi-row UPDATE ... SET is_primary = (id = p_token_id) the physical row-processing order
--   is unspecified. If the promote row is processed before the demote row, two rows for the same user
--   transiently carry is_primary = true and the index aborts the statement. Two ordered UPDATE statements
--   in one transaction avoid this: after statement 1 completes, zero primaries exist; statement 2 promotes into
--   the now-free index slot. Transaction atomicity makes the switch all-or-nothing to other sessions.
--
-- Trigger ordering: the demote UPDATE fires mirror_primary_token_to_profile for the OLD primary (clears
--   profile mirror via its OLD-primary+approved clear branch, guarded to only clear when the profile still
--   points at the old mint); the promote UPDATE then fires it for the NEW primary (sets mirror to the new
--   mint/ticker). Final state: profile points at the new primary.
--
-- Why no direct profile writes: the Increment 1 canonical mirror exemption in enforce_token_approval()
--   (migration 20261124000000) permits the trigger-nested profile UPDATE (pg_trigger_depth() >= 2 AND values
--   equal the creator's current approved primary row) even under an authenticated non-admin JWT, so the RPC
--   must not and does not touch public.profiles.
--
-- Concurrency: all three state-changing RPCs (review_creator_token, submit_creator_token,
--   set_primary_creator_token) now lock the creator's rows in deterministic `ORDER BY id` order
--   first, eliminating the ABBA deadlock window against review_creator_token and
--   submit_creator_token. The deterministic full-lock is taken before the target-row read,
--   which becomes a re-read under the already-held lock set; the non-deferrable unique index
--   remains the hard backstop.

CREATE OR REPLACE FUNCTION public.set_primary_creator_token(
    p_token_id uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_status text;
    v_source text;
    v_is_primary boolean;
    v_user uuid := auth.uid();
BEGIN
    -- Check if the user is authenticated
    IF v_user IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
        USING ERRCODE = '42501';
    END IF;

    -- Lock all of the creator's token rows in deterministic order
    PERFORM 1 FROM public.creator_tokens WHERE user_id = v_user ORDER BY id FOR UPDATE;

    -- Re-read the target token row under the already-held lock
    SELECT 
        status,
        source,
        is_primary
    INTO 
        v_status,
        v_source,
        v_is_primary
    FROM public.creator_tokens
    WHERE id = p_token_id AND user_id = v_user
    FOR UPDATE;

    -- Check if the token exists and is owned by the authenticated user
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Token not found or not owned'
        USING ERRCODE = '42501';
    END IF;

    -- Check if the token is approved
    IF v_status <> 'approved' THEN
        RAISE EXCEPTION 'Token must be approved to become primary (current status: %)', v_status
        USING ERRCODE = '22023';
    END IF;

    -- Check if the token is from a legitimate source
    IF v_source NOT IN ('submission', 'backfill', 'external') THEN
        RAISE EXCEPTION 'Simulated or quarantined tokens cannot become primary'
        USING ERRCODE = '22023';
    END IF;

    -- Idempotency: if the token is already primary, return immediately
    IF v_is_primary THEN
        RETURN;
    END IF;

    -- Atomic switch: demote first, then promote
    -- Demote all other primary tokens for the user
    UPDATE public.creator_tokens
    SET is_primary = false
    WHERE user_id = v_user
    AND is_primary = true
    AND id <> p_token_id;

    -- Promote the target token
    UPDATE public.creator_tokens
    SET is_primary = true
    WHERE id = p_token_id
    AND user_id = v_user;

END;
$$;

-- Revoke all permissions from PUBLIC and anon
REVOKE ALL ON FUNCTION public.set_primary_creator_token(uuid) FROM PUBLIC, anon;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION public.set_primary_creator_token(uuid) TO authenticated;

-- Set the owner to postgres
ALTER FUNCTION public.set_primary_creator_token(uuid) OWNER TO postgres;
