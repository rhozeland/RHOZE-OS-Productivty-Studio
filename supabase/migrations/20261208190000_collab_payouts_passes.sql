-- RhozeOS distribution money: roster from rhozeland.com, splits, passes, dry-run payouts.
-- Collaboration workflow (applications, invites, boards) stays on rhozeland.com.
-- Additive only. Existing tables are not rewritten.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS collab_platform_fee_bps integer NOT NULL DEFAULT 0;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_collab_platform_fee_bps_range;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_collab_platform_fee_bps_range
  CHECK (collab_platform_fee_bps >= 0 AND collab_platform_fee_bps <= 10000);

COMMENT ON COLUMN public.projects.collab_platform_fee_bps IS
  'Rhozeland cut in basis points, taken before collaborator splits. Default 0 until Michael sets it.';

COMMENT ON COLUMN public.projects.backer_tokenized IS
  'Optional per-project toggle. The coin itself lives in project_coins.';

-- One DevNet coin per project. Off until the creator turns the toggle on.
CREATE TABLE IF NOT EXISTS public.project_coins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE REFERENCES public.projects(id) ON DELETE CASCADE,
  mint text NOT NULL,
  symbol text NOT NULL,
  supply numeric,
  network text NOT NULL DEFAULT 'devnet' CHECK (network = 'devnet'),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_coins_supply_nonneg CHECK (supply IS NULL OR supply >= 0)
);

ALTER TABLE public.project_coins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS project_coins_read ON public.project_coins;
CREATE POLICY project_coins_read ON public.project_coins
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND (p.is_public OR p.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS project_coins_owner_write ON public.project_coins;
CREATE POLICY project_coins_owner_write ON public.project_coins
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));

GRANT SELECT ON public.project_coins TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.project_coins TO authenticated;
GRANT ALL ON public.project_coins TO service_role;

-- Published fields rhozeland.com can hand to /pitch/:id.
CREATE TABLE IF NOT EXISTS public.distribution_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  title text NOT NULL,
  cover_url text,
  creator_name text,
  pitch text,
  goal_cad numeric,
  slug text,
  tokenized boolean NOT NULL DEFAULT false,
  coin_mint text,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT distribution_handoffs_goal_nonneg CHECK (goal_cad IS NULL OR goal_cad >= 0)
);

-- Read model. Written only by the handoff function, from rhozeland.com's team list.
CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handoff_id uuid NOT NULL REFERENCES public.distribution_handoffs(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  display_name text NOT NULL,
  role text NOT NULL,
  wallet text,
  suggested_split_percent numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_members_split_range CHECK (
    suggested_split_percent IS NULL
    OR (suggested_split_percent > 0 AND suggested_split_percent <= 100)
  )
);

CREATE TABLE IF NOT EXISTS public.project_collab_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.project_members(id) ON DELETE CASCADE,
  percent numeric(6, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, member_id),
  CONSTRAINT project_collab_splits_percent_positive CHECK (percent > 0 AND percent <= 100)
);

-- Sum must be 100 once the transaction commits. One RPC writes the whole set.
CREATE OR REPLACE FUNCTION public.enforce_collab_split_sum()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  pid uuid := COALESCE(NEW.project_id, OLD.project_id);
  total numeric;
  n int;
BEGIN
  SELECT count(*), coalesce(sum(percent), 0) INTO n, total
  FROM public.project_collab_splits
  WHERE project_id = pid;
  IF n > 0 AND round(total, 2) <> 100 THEN
    RAISE EXCEPTION 'Collaborator splits must sum to 100';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS project_collab_splits_sum ON public.project_collab_splits;
CREATE CONSTRAINT TRIGGER project_collab_splits_sum
  AFTER INSERT OR UPDATE OR DELETE ON public.project_collab_splits
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_collab_split_sum();

CREATE TABLE IF NOT EXISTS public.backer_pass_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_sol numeric(20, 9) NOT NULL,
  perks text,
  supply integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT backer_pass_tiers_price_positive CHECK (price_sol > 0),
  CONSTRAINT backer_pass_tiers_supply_positive CHECK (supply IS NULL OR supply > 0)
);

-- A pass is a database record on DevNet. on_chain_mint is the later mint hook.
CREATE TABLE IF NOT EXISTS public.backer_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  tier_id uuid NOT NULL REFERENCES public.backer_pass_tiers(id) ON DELETE RESTRICT,
  backer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  backing_id uuid NOT NULL UNIQUE REFERENCES public.backings(id) ON DELETE CASCADE,
  wallet text NOT NULL,
  network text NOT NULL DEFAULT 'devnet' CHECK (network = 'devnet'),
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'revoked')),
  on_chain_mint text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.distribution_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  supporters_only boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payout_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dry_run boolean NOT NULL DEFAULT true,
  pool_lamports bigint NOT NULL,
  fee_bps integer NOT NULL,
  fee_lamports bigint NOT NULL,
  distributable_lamports bigint NOT NULL,
  treasury text NOT NULL,
  network text NOT NULL DEFAULT 'devnet' CHECK (network = 'devnet'),
  status text NOT NULL DEFAULT 'dry_run',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payout_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.payout_runs(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.project_members(id) ON DELETE RESTRICT,
  percent numeric(6, 2) NOT NULL,
  lamports bigint NOT NULL,
  destination text
);

ALTER TABLE public.distribution_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_collab_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backer_pass_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backer_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distribution_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_lines ENABLE ROW LEVEL SECURITY;

-- Published handoff fields are public. Wallets are not on this table.
DROP POLICY IF EXISTS handoffs_public_read ON public.distribution_handoffs;
CREATE POLICY handoffs_public_read ON public.distribution_handoffs
  FOR SELECT TO anon, authenticated
  USING (published = true);

-- Roster names are public with the handoff. Wallets are not in this view.
CREATE OR REPLACE VIEW public.project_roster_public AS
SELECT m.id, m.handoff_id, m.project_id, m.display_name, m.role, m.suggested_split_percent
FROM public.project_members m
JOIN public.distribution_handoffs h ON h.id = m.handoff_id
WHERE h.published = true;

GRANT SELECT ON public.project_roster_public TO anon, authenticated;

DROP POLICY IF EXISTS members_owner_read ON public.project_members;
CREATE POLICY members_owner_read ON public.project_members
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_members.project_id AND p.user_id = auth.uid()
    )
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
  );

DROP POLICY IF EXISTS splits_owner_all ON public.project_collab_splits;
CREATE POLICY splits_owner_read ON public.project_collab_splits
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND (p.user_id = auth.uid() OR p.is_public)
    )
  );

DROP POLICY IF EXISTS tiers_public_read ON public.backer_pass_tiers;
CREATE POLICY tiers_public_read ON public.backer_pass_tiers
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.is_public)
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
  );

DROP POLICY IF EXISTS tiers_owner_write ON public.backer_pass_tiers;
CREATE POLICY tiers_owner_write ON public.backer_pass_tiers
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid()));

DROP POLICY IF EXISTS passes_read ON public.backer_passes;
CREATE POLICY passes_read ON public.backer_passes
  FOR SELECT TO authenticated
  USING (
    backer_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
  );

-- Supporters-only posts are hidden unless you wrote them, own the project, or hold a pass.
DROP POLICY IF EXISTS posts_read ON public.distribution_posts;
CREATE POLICY posts_read ON public.distribution_posts
  FOR SELECT TO anon, authenticated
  USING (
    supporters_only = false
    OR author_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.backer_passes bp
      WHERE bp.project_id = distribution_posts.project_id
        AND bp.backer_id = auth.uid()
        AND bp.status = 'issued'
    )
  );

DROP POLICY IF EXISTS posts_owner_write ON public.distribution_posts;
CREATE POLICY posts_owner_write ON public.distribution_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
  );

DROP POLICY IF EXISTS payout_runs_read ON public.payout_runs;
CREATE POLICY payout_runs_read ON public.payout_runs
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.user_id = auth.uid())
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
  );

DROP POLICY IF EXISTS payout_lines_read ON public.payout_lines;
CREATE POLICY payout_lines_read ON public.payout_lines
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.payout_runs r
      JOIN public.projects p ON p.id = r.project_id
      WHERE r.id = run_id
        AND (r.created_by = auth.uid() OR p.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role))
    )
  );

GRANT SELECT ON public.distribution_handoffs TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.backer_pass_tiers TO authenticated;
GRANT SELECT ON public.backer_passes TO authenticated;
GRANT SELECT ON public.distribution_posts TO anon, authenticated;
GRANT INSERT ON public.distribution_posts TO authenticated;
GRANT SELECT ON public.payout_runs TO authenticated;
GRANT SELECT ON public.payout_lines TO authenticated;
GRANT SELECT ON public.project_collab_splits TO authenticated;
GRANT ALL ON public.distribution_handoffs TO service_role;
GRANT ALL ON public.project_members TO service_role;
GRANT ALL ON public.project_collab_splits TO service_role;
GRANT ALL ON public.backer_passes TO service_role;
GRANT ALL ON public.payout_runs TO service_role;
GRANT ALL ON public.payout_lines TO service_role;

-- Replaces the split rows in one transaction so the deferred sum check runs once.
CREATE OR REPLACE FUNCTION public.set_collab_splits(
  _project_id uuid,
  _fee_bps integer,
  _splits jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row jsonb;
  total numeric := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = _project_id
      AND (p.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role))
  ) THEN
    RAISE EXCEPTION 'Only the creator or a Rhozeland admin can set splits';
  END IF;
  IF _fee_bps < 0 OR _fee_bps > 10000 THEN
    RAISE EXCEPTION 'Platform fee must be between 0 and 10000 basis points';
  END IF;

  DELETE FROM public.project_collab_splits WHERE project_id = _project_id;

  FOR row IN SELECT * FROM jsonb_array_elements(coalesce(_splits, '[]'::jsonb))
  LOOP
    total := total + (row->>'percent')::numeric;
    INSERT INTO public.project_collab_splits (project_id, member_id, percent)
    VALUES (_project_id, (row->>'member_id')::uuid, (row->>'percent')::numeric);
  END LOOP;

  IF jsonb_array_length(coalesce(_splits, '[]'::jsonb)) > 0 AND round(total, 2) <> 100 THEN
    RAISE EXCEPTION 'Collaborator splits must sum to 100';
  END IF;

  UPDATE public.projects
  SET collab_platform_fee_bps = _fee_bps
  WHERE id = _project_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_collab_splits(uuid, integer, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_collab_splits(uuid, integer, jsonb) TO authenticated;

-- Service-role helper so a handoff can write every split in one transaction.
CREATE OR REPLACE FUNCTION public.replace_collab_splits(_project_id uuid, _splits jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row jsonb;
BEGIN
  DELETE FROM public.project_collab_splits WHERE project_id = _project_id;
  FOR row IN SELECT * FROM jsonb_array_elements(coalesce(_splits, '[]'::jsonb))
  LOOP
    INSERT INTO public.project_collab_splits (project_id, member_id, percent)
    VALUES (_project_id, (row->>'member_id')::uuid, (row->>'percent')::numeric);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_collab_splits(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.replace_collab_splits(uuid, jsonb) TO service_role;
