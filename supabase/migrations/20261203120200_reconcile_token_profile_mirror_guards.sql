-- Reconcile the profile approval guard and canonical token mirror after the
-- Task156 and US169 migration streams have both been applied.
--
-- The chronological stream can leave the mirror exception overwritten by the
-- hardened Task156 guard; an --include-all incremental stream can leave the
-- cancellation exception overwritten by the older canonical-mirror migration.
-- This definition preserves both behaviors regardless of the prior ordering.

-- Fail closed if earlier data changes somehow left multiple canonical primary
-- rows. The mirror must not choose an arbitrary profile token in that state.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.creator_tokens
     WHERE is_primary = true
       AND status = 'approved'
     GROUP BY user_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot reconcile profile token mirrors: a creator has multiple approved primary tokens';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_token_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_jwt_claims json;
  v_changed_cols text;
  v_is_canonical_mirror boolean := false;
  v_is_canonical_mirror_clear boolean := false;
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

  -- Only trust service-role calls authenticated by PostgREST.
  IF v_jwt_claims IS NOT NULL
     AND v_jwt_claims->>'role' = 'service_role'
     AND session_user = 'authenticator' THEN
    RETURN NEW;
  END IF;

  -- Maintenance bypass is restricted to the canonical database roles.
  IF session_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- The cancellation RPC may clear only the caller's own complete legacy
  -- submission state. Preserve the Task156 exception and its exact scope.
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

  -- Live token fields may bypass pending routing only for a nested mirror write
  -- whose exact mint and ticker equal the current approved primary row. Continue
  -- below so a nested write cannot also mutate protected review metadata.
  IF (NEW.token_mint_address IS DISTINCT FROM OLD.token_mint_address)
     OR (NEW.token_ticker IS DISTINCT FROM OLD.token_ticker) THEN
    IF pg_trigger_depth() >= 2
       AND EXISTS (
         SELECT 1
           FROM public.creator_tokens ct
          WHERE ct.user_id = NEW.user_id
            AND ct.is_primary = true
            AND ct.status = 'approved'
            AND ct.mint_address = NEW.token_mint_address
            AND ct.ticker = NEW.token_ticker
       ) THEN
      v_is_canonical_mirror := true;
    END IF;

    -- A token-trigger may clear only the exact old live association after its
    -- approved primary was removed. The transaction-local marker is set by the
    -- mirror trigger, but it is never sufficient by itself: nested trigger
    -- depth, the exact user/mint, a null destination, and absence of another
    -- approved primary are all required. Do not return here; protected review
    -- fields are still checked below.
    IF NOT v_is_canonical_mirror
       AND (NEW.token_mint_address IS NULL OR NEW.token_mint_address = '')
       AND (NEW.token_ticker IS NULL OR NEW.token_ticker = '')
       AND pg_trigger_depth() >= 2
       AND current_setting('rhoze.token_mirror_clear_user', true) = OLD.user_id::text
       AND current_setting('rhoze.token_mirror_clear_mint', true) = OLD.token_mint_address
       AND OLD.token_mint_address IS NOT NULL
       AND session_user = 'authenticator'
       AND auth.uid() IS NOT NULL
       AND auth.uid() = OLD.user_id
       AND NOT EXISTS (
         SELECT 1
           FROM public.creator_tokens ct
          WHERE ct.user_id = NEW.user_id
            AND ct.is_primary = true
            AND ct.status = 'approved'
       ) THEN
      v_is_canonical_mirror_clear := true;
    END IF;

    IF NOT v_is_canonical_mirror AND NOT v_is_canonical_mirror_clear THEN
      -- Clearing both live fields remains a permitted full reset.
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

      -- All other live token changes become pending submissions.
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
  END IF;

  -- The six profile review-state fields stay protected, including on a
  -- canonical mirror write.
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

CREATE OR REPLACE FUNCTION public.mirror_primary_token_to_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_mint text;
  v_current_ticker text;
  v_previous_clear_user text;
  v_previous_clear_mint text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_primary AND OLD.status = 'approved' THEN
      SELECT ct.mint_address, ct.ticker
        INTO v_current_mint, v_current_ticker
        FROM public.creator_tokens ct
       WHERE ct.user_id = OLD.user_id
         AND ct.is_primary = true
         AND ct.status = 'approved'
       ORDER BY ct.id
       LIMIT 1;

      IF FOUND THEN
        UPDATE public.profiles p
           SET token_mint_address = v_current_mint,
               token_ticker = v_current_ticker
         WHERE p.user_id = OLD.user_id
           AND (p.token_mint_address IS DISTINCT FROM v_current_mint
             OR p.token_ticker IS DISTINCT FROM v_current_ticker);
      ELSE
        -- Compare-and-clear: a stale row may clear only its own association,
        -- never a newer token that now occupies the profile mirror. The
        -- marker scopes the guard's pending-preserving clear to this trigger.
        v_previous_clear_user := current_setting('rhoze.token_mirror_clear_user', true);
        v_previous_clear_mint := current_setting('rhoze.token_mirror_clear_mint', true);
        PERFORM set_config('rhoze.token_mirror_clear_user', OLD.user_id::text, true);
        PERFORM set_config('rhoze.token_mirror_clear_mint', OLD.mint_address, true);
        UPDATE public.profiles p
           SET token_mint_address = NULL,
               token_ticker = NULL
         WHERE p.user_id = OLD.user_id
           AND p.token_mint_address = OLD.mint_address;
        PERFORM set_config('rhoze.token_mirror_clear_user', COALESCE(v_previous_clear_user, ''), true);
        PERFORM set_config('rhoze.token_mirror_clear_mint', COALESCE(v_previous_clear_mint, ''), true);
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.is_primary
     AND OLD.status = 'approved'
     AND (NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NOT (NEW.is_primary AND NEW.status = 'approved')) THEN
    SELECT ct.mint_address, ct.ticker
      INTO v_current_mint, v_current_ticker
      FROM public.creator_tokens ct
     WHERE ct.user_id = OLD.user_id
       AND ct.is_primary = true
       AND ct.status = 'approved'
     ORDER BY ct.id
     LIMIT 1;

    IF FOUND THEN
      UPDATE public.profiles p
         SET token_mint_address = v_current_mint,
             token_ticker = v_current_ticker
       WHERE p.user_id = OLD.user_id
         AND (p.token_mint_address IS DISTINCT FROM v_current_mint
           OR p.token_ticker IS DISTINCT FROM v_current_ticker);
    ELSE
      v_previous_clear_user := current_setting('rhoze.token_mirror_clear_user', true);
      v_previous_clear_mint := current_setting('rhoze.token_mirror_clear_mint', true);
      PERFORM set_config('rhoze.token_mirror_clear_user', OLD.user_id::text, true);
      PERFORM set_config('rhoze.token_mirror_clear_mint', OLD.mint_address, true);
      UPDATE public.profiles p
         SET token_mint_address = NULL,
             token_ticker = NULL
       WHERE p.user_id = OLD.user_id
         AND p.token_mint_address = OLD.mint_address;
      PERFORM set_config('rhoze.token_mirror_clear_user', COALESCE(v_previous_clear_user, ''), true);
      PERFORM set_config('rhoze.token_mirror_clear_mint', COALESCE(v_previous_clear_mint, ''), true);
    END IF;
  END IF;

  IF NEW.is_primary AND NEW.status = 'approved' THEN
    UPDATE public.profiles p
       SET token_mint_address = NEW.mint_address,
           token_ticker = NEW.ticker
     WHERE p.user_id = NEW.user_id
       AND (p.token_mint_address IS DISTINCT FROM NEW.mint_address
         OR p.token_ticker IS DISTINCT FROM NEW.ticker);
  END IF;

  RETURN NEW;
END;
$$;

-- Populate only profiles with no token association at all. A non-empty profile
-- association may have been approved through the still-live legacy profile RPC;
-- creator_tokens alone cannot prove that it is stale. Preserve those values and
-- report any conflict for explicit follow-up. This avoids changing token_generation
-- (and revoking grants) for an association whose provenance has not been reconciled.
UPDATE public.profiles p
   SET token_mint_address = ct.mint_address,
       token_ticker = ct.ticker
  FROM public.creator_tokens ct
 WHERE ct.user_id = p.user_id
   AND ct.is_primary = true
   AND ct.status = 'approved'
   AND COALESCE(NULLIF(btrim(p.token_mint_address), ''), '') = ''
   AND COALESCE(NULLIF(btrim(p.token_ticker), ''), '') = '';

DO $$
DECLARE
  v_conflict record;
BEGIN
  -- Report non-empty legacy associations that differ from the canonical primary
  -- (or have no canonical primary). They are deliberately not changed here.
  FOR v_conflict IN
    SELECT p.user_id,
           p.token_mint_address AS profile_mint,
           p.token_ticker AS profile_ticker,
           ct.mint_address AS canonical_mint,
           ct.ticker AS canonical_ticker
      FROM public.profiles p
      LEFT JOIN LATERAL (
        SELECT primary_token.mint_address, primary_token.ticker
          FROM public.creator_tokens primary_token
         WHERE primary_token.user_id = p.user_id
           AND primary_token.is_primary = true
           AND primary_token.status = 'approved'
         ORDER BY primary_token.id
         LIMIT 1
      ) ct ON true
     WHERE (COALESCE(NULLIF(btrim(p.token_mint_address), ''), '') <> ''
         OR COALESCE(NULLIF(btrim(p.token_ticker), ''), '') <> '')
       AND (ct.mint_address IS NULL
         OR p.token_mint_address IS DISTINCT FROM ct.mint_address
         OR p.token_ticker IS DISTINCT FROM ct.ticker)
     ORDER BY p.user_id
  LOOP
    RAISE WARNING
      'Preserved profile token association for user % (profile mint/ticker %/%, canonical mint/ticker %/%)',
      v_conflict.user_id,
      v_conflict.profile_mint,
      v_conflict.profile_ticker,
      v_conflict.canonical_mint,
      v_conflict.canonical_ticker;
  END LOOP;

  -- Fail only if an entirely empty association with an approved primary was
  -- missed. Non-empty conflicts are logged above and remain untouched.
  IF EXISTS (
    SELECT 1
      FROM public.creator_tokens ct
      JOIN public.profiles p ON p.user_id = ct.user_id
     WHERE ct.is_primary = true
       AND ct.status = 'approved'
       AND COALESCE(NULLIF(btrim(p.token_mint_address), ''), '') = ''
       AND COALESCE(NULLIF(btrim(p.token_ticker), ''), '') = ''
  ) THEN
    RAISE EXCEPTION 'Empty profile token association was not populated from the approved primary';
  END IF;
END;
$$;
