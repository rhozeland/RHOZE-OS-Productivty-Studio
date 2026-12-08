-- Rhozeland Backer desk.
-- Quotes from CoinGecko are stored on backings. Settlement is Devnet only.
-- price_cache keeps the Pro API inside a 30–60s window.
-- A backer cannot mark their own row verified. The edge function does that
-- with the service role after it sees the SOL land.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS devnet_treasury text;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_devnet_treasury_format;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_devnet_treasury_format
  CHECK (
    devnet_treasury IS NULL
    OR devnet_treasury ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
  );

COMMENT ON COLUMN public.projects.devnet_treasury IS
  'Devnet address that receives Rhozeland Backer test SOL. Not a mainnet treasury.';

CREATE TABLE IF NOT EXISTS public.backings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  backer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  input_amount numeric(20, 8) NOT NULL,
  input_currency text NOT NULL CHECK (input_currency IN ('cad', 'usd', 'sol')),
  amount_cad numeric(20, 2) NOT NULL,
  amount_usd numeric(20, 2) NOT NULL,
  amount_sol numeric(20, 9) NOT NULL,
  lamports bigint NOT NULL,
  rate_sol_cad numeric(20, 8) NOT NULL,
  rate_sol_usd numeric(20, 8) NOT NULL,
  quoted_at timestamptz NOT NULL,
  tx_signature text,
  network text NOT NULL DEFAULT 'devnet' CHECK (network = 'devnet'),
  status text NOT NULL DEFAULT 'quoted' CHECK (status IN ('quoted', 'signed', 'verified', 'failed')),
  mint text,
  liquidity_pass boolean,
  failure_reason text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT backings_amounts_positive CHECK (
    input_amount > 0
    AND amount_sol > 0
    AND lamports > 0
    AND amount_cad >= 0
    AND amount_usd >= 0
    AND rate_sol_cad > 0
    AND rate_sol_usd > 0
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS backings_tx_signature_uidx
  ON public.backings (tx_signature)
  WHERE tx_signature IS NOT NULL;

CREATE INDEX IF NOT EXISTS backings_project_created_idx
  ON public.backings (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS backings_backer_idx
  ON public.backings (backer_id, created_at DESC);

DROP TRIGGER IF EXISTS update_backings_updated_at ON public.backings;
CREATE TRIGGER update_backings_updated_at
  BEFORE UPDATE ON public.backings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Invoker rights on purpose. current_user is the caller.
-- service_role may rewrite a verified settlement after the chain check.
-- A security-definer function would run as the owner and skip this guard.
CREATE OR REPLACE FUNCTION public.guard_backing_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'quoted' OR NEW.network <> 'devnet' THEN
      RAISE EXCEPTION 'backings must start as quoted on devnet';
    END IF;
    IF NEW.tx_signature IS NOT NULL OR NEW.verified_at IS NOT NULL THEN
      RAISE EXCEPTION 'signature is set after signing';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.backer_id IS DISTINCT FROM OLD.backer_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id
     OR NEW.input_amount IS DISTINCT FROM OLD.input_amount
     OR NEW.input_currency IS DISTINCT FROM OLD.input_currency
     OR NEW.amount_cad IS DISTINCT FROM OLD.amount_cad
     OR NEW.amount_usd IS DISTINCT FROM OLD.amount_usd
     OR NEW.amount_sol IS DISTINCT FROM OLD.amount_sol
     OR NEW.lamports IS DISTINCT FROM OLD.lamports
     OR NEW.rate_sol_cad IS DISTINCT FROM OLD.rate_sol_cad
     OR NEW.rate_sol_usd IS DISTINCT FROM OLD.rate_sol_usd
     OR NEW.quoted_at IS DISTINCT FROM OLD.quoted_at
     OR NEW.network IS DISTINCT FROM OLD.network
     OR NEW.mint IS DISTINCT FROM OLD.mint
     OR NEW.liquidity_pass IS DISTINCT FROM OLD.liquidity_pass
  THEN
    RAISE EXCEPTION 'quote fields are immutable';
  END IF;

  -- Only the verify function, running as service_role, may stamp verified_at.
  IF NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
    RAISE EXCEPTION 'verified_at is set by the server';
  END IF;

  IF OLD.status = 'quoted' AND NEW.status = 'signed' THEN
    IF NEW.tx_signature IS NULL OR char_length(NEW.tx_signature) < 64 THEN
      RAISE EXCEPTION 'signed backings need a transaction signature';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status IN ('quoted', 'signed') AND NEW.status = 'failed' THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'invalid backing status change';
END;
$$;

DROP TRIGGER IF EXISTS guard_backing_write ON public.backings;
CREATE TRIGGER guard_backing_write
  BEFORE INSERT OR UPDATE ON public.backings
  FOR EACH ROW EXECUTE FUNCTION public.guard_backing_write();

ALTER TABLE public.backings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS backings_select ON public.backings;
CREATE POLICY backings_select ON public.backings
  FOR SELECT
  TO anon, authenticated
  USING (
    auth.uid() = backer_id
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.user_id = auth.uid()
    )
    OR (
      status = 'verified'
      AND EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_id AND p.is_public = true
      )
    )
  );

DROP POLICY IF EXISTS backings_insert ON public.backings;
CREATE POLICY backings_insert ON public.backings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = backer_id
    AND status = 'quoted'
    AND network = 'devnet'
    AND amount_sol > 0
    AND input_amount > 0
  );

DROP POLICY IF EXISTS backings_update ON public.backings;
CREATE POLICY backings_update ON public.backings
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = backer_id)
  WITH CHECK (
    auth.uid() = backer_id
    AND status IN ('quoted', 'signed', 'failed')
  );

DROP POLICY IF EXISTS backings_delete ON public.backings;
CREATE POLICY backings_delete ON public.backings
  FOR DELETE
  TO authenticated
  USING (auth.uid() = backer_id AND status = 'quoted');

GRANT SELECT, INSERT, UPDATE, DELETE ON public.backings TO authenticated;
GRANT SELECT ON public.backings TO anon;
GRANT ALL ON public.backings TO service_role;

-- Only the edge functions read and write prices. No client policy.
CREATE TABLE IF NOT EXISTS public.price_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

ALTER TABLE public.price_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.price_cache FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.price_cache TO service_role;

COMMENT ON TABLE public.backings IS
  'Rhozeland Backer quotes and Devnet settlements. Not an investment record of returns.';
COMMENT ON TABLE public.price_cache IS
  'Short CoinGecko cache for Rhozeland Backer. Service role only.';
