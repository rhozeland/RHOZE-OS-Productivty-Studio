-- US169 / Task #188 Increment 2A — canonical admin review/approval for creator_tokens;
-- supersedes the review_creator_token definition from 20260530064402 (never edit the historical migration);
-- note the TOCTOU binding is unconditional (no _strict flag) following the review_token_submission v5 pattern;
-- note it relies on mirror_primary_token_to_profile for profiles sync and is compatible with the Increment 1 canonical-mirror exemption in enforce_token_approval;
-- auto-promotion is source-gated: only submission/backfill/external sources may become primary via review — simulated NEVER becomes primary via review.

DROP FUNCTION IF EXISTS public.review_creator_token(uuid, text, text);

CREATE OR REPLACE FUNCTION public.review_creator_token(
   _token_id            uuid,
   _decision            text,
   _reason              text DEFAULT NULL,
   _expected_mint       text DEFAULT NULL,
   _expected_ticker     text DEFAULT NULL,
   _expected_updated_at timestamptz DEFAULT NULL
) RETURNS public.creator_tokens
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_row public.creator_tokens;
  v_has_other_primary boolean;
  v_source_is_eligible boolean;
BEGIN
  -- Admin check
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  -- Validate decision
  IF _decision IS NULL OR _decision NOT IN ('approved','rejected') THEN
    RAISE EXCEPTION 'invalid decision';
  END IF;

  -- Resolve creator
  SELECT user_id INTO v_user_id FROM public.creator_tokens WHERE id = _token_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'token_not_found';
  END IF;

  -- TOCTOU locking: lock ALL of that creator's token rows in deterministic order
  PERFORM 1 FROM public.creator_tokens ct WHERE ct.user_id = v_user_id ORDER BY ct.id FOR UPDATE;

  -- Re-read the target under lock
  SELECT * INTO v_row FROM public.creator_tokens WHERE id = _token_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'token_not_found';
  END IF;

  -- Only pending rows are reviewable
  IF v_row.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'token_already_resolved: token is no longer pending (status: %)', v_row.status;
  END IF;

  -- Stale-view binding, unconditional, NULL-safe
  IF NOT (v_row.mint_address IS NOT DISTINCT FROM _expected_mint
      AND v_row.ticker      IS NOT DISTINCT FROM _expected_ticker
      AND v_row.updated_at  IS NOT DISTINCT FROM _expected_updated_at) THEN
    RAISE EXCEPTION 'token_changed: pending values differ from what was displayed — refresh the review queue';
  END IF;

  -- Approval branch
  IF _decision = 'approved' THEN
    SELECT EXISTS(
      SELECT 1 FROM public.creator_tokens ct
      WHERE ct.user_id = v_user_id
        AND ct.id <> _token_id
        AND ct.is_primary = true
        AND ct.status = 'approved'
    ) INTO v_has_other_primary;

    -- Check if the source is eligible for auto-promotion
    v_source_is_eligible := v_row.source IN ('submission', 'backfill', 'external');

    UPDATE public.creator_tokens
       SET status = 'approved',
           approved_at = now(),
           approved_by = auth.uid(),
           reject_reason = NULL,
           is_primary = (v_source_is_eligible AND NOT v_has_other_primary)
     WHERE id = _token_id
     RETURNING * INTO v_row;

  -- Rejection branch
  ELSE
    UPDATE public.creator_tokens
       SET status = 'rejected',
           reject_reason = _reason,
           is_primary = false
     WHERE id = _token_id
     RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

-- Grant hygiene (fixes audit finding from 20260530064402 which never revoked PUBLIC)
REVOKE ALL ON FUNCTION public.review_creator_token(uuid, text, text, text, text, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.review_creator_token(uuid, text, text, text, text, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.review_creator_token(uuid, text, text, text, text, timestamptz) TO authenticated;

COMMENT ON FUNCTION public.review_creator_token(uuid, text, text, text, text, timestamptz) IS 'US169 Task #188 Increment 2A: admin-only canonical creator-token review. Locks the creator''s token rows FOR UPDATE, binds to expected mint/ticker/updated_at (TOCTOU), only reviews pending rows, auto-promotes to primary when no other approved primary exists and source is submission/backfill/external (simulated NEVER becomes primary via review), relies on mirror_primary_token_to_profile for profiles sync.';

-- Callers must pass the row's mint/ticker/updated_at as displayed, and that reason is stored verbatim (NULL allowed).
