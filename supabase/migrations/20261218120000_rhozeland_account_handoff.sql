-- Connect a rhozeland.com account to a rhozeland.app account.
-- Additive only: existing profile, credit, and project rows stay as they are.
-- The edge functions write these tables. Signed-in users can read their own rows.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS pitch_deadline_at timestamptz,
  ADD COLUMN IF NOT EXISTS pitch_backers_get text,
  ADD COLUMN IF NOT EXISTS rhozeland_handoff_id text,
  ADD COLUMN IF NOT EXISTS rhozeland_creator_name text,
  ADD COLUMN IF NOT EXISTS tokenize_opt_in boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.projects.pitch_deadline_at IS
  'Pitch deadline chosen when a rhozeland.com project is published on RhozeOS.';
COMMENT ON COLUMN public.projects.pitch_backers_get IS
  'What backers receive. Prefilled from the handoff, edited before publish.';
COMMENT ON COLUMN public.projects.rhozeland_handoff_id IS
  'rz_handoffs id on rhozeland.com. One imported project per handoff.';
COMMENT ON COLUMN public.projects.rhozeland_creator_name IS
  'Creator name that arrived with the Distribute snapshot.';
COMMENT ON COLUMN public.projects.tokenize_opt_in IS
  'Creator asked to tokenize. A mint is optional and does not launch a coin.';

CREATE UNIQUE INDEX IF NOT EXISTS projects_rhozeland_handoff_uidx
  ON public.projects (rhozeland_handoff_id)
  WHERE rhozeland_handoff_id IS NOT NULL;

-- One rhozeland.com person linked to one rhozeland.app login, matched by verified email.
CREATE TABLE IF NOT EXISTS public.rhozeland_account_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  rhozeland_user_id text NOT NULL UNIQUE,
  email text NOT NULL,
  display_name text,
  avatar_url text,
  bio text,
  headline text,
  location text,
  username text,
  website text,
  points_balance numeric NOT NULL DEFAULT 0,
  profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  linked_at timestamptz NOT NULL DEFAULT now(),
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rhozeland_account_links_balance_nonneg CHECK (points_balance >= 0)
);

COMMENT ON TABLE public.rhozeland_account_links IS
  'Link between a RhozeOS login and the rhozeland.com user who pressed Distribute.';

CREATE INDEX IF NOT EXISTS rhozeland_account_links_email_idx
  ON public.rhozeland_account_links (lower(email));

-- Points history copied from rhozeland.com. Not spendable RhozeOS credits.
CREATE TABLE IF NOT EXISTS public.rhozeland_points_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  link_id uuid NOT NULL REFERENCES public.rhozeland_account_links(id) ON DELETE CASCADE,
  source_ref text,
  amount numeric NOT NULL,
  balance_after numeric,
  reason text NOT NULL,
  occurred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rhozeland_points_ledger_user_idx
  ON public.rhozeland_points_ledger (user_id, occurred_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS rhozeland_points_ledger_source_uidx
  ON public.rhozeland_points_ledger (link_id, source_ref)
  WHERE source_ref IS NOT NULL;

COMMENT ON TABLE public.rhozeland_points_ledger IS
  'Synced rhozeland.com points. Shown beside RhozeOS credits. Never added into user_credits.';

-- The imported Distribute packet. Snapshot keeps the owner-only Square rows.
CREATE TABLE IF NOT EXISTS public.rhozeland_handoff_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  handoff_id text NOT NULL UNIQUE,
  jti text NOT NULL,
  snapshot_hash text NOT NULL,
  email text NOT NULL,
  source_ref text,
  snapshot jsonb,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'claiming'
    CHECK (status IN ('claiming', 'ready', 'published', 'failed')),
  pitch_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

CREATE INDEX IF NOT EXISTS rhozeland_handoff_imports_user_idx
  ON public.rhozeland_handoff_imports (user_id, created_at DESC);

COMMENT ON TABLE public.rhozeland_handoff_imports IS
  'One row per Distribute token. claiming means the export is in flight.';

CREATE TABLE IF NOT EXISTS public.project_handoff_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_id text,
  name text NOT NULL,
  url text NOT NULL,
  kind text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_handoff_files_project_idx
  ON public.project_handoff_files (project_id);

COMMENT ON TABLE public.project_handoff_files IS
  'Files named in a Distribute snapshot. Owner-only; paths may be private.';

CREATE TABLE IF NOT EXISTS public.project_reward_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_cad numeric NOT NULL,
  perks text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_reward_tiers_price_nonneg CHECK (price_cad >= 0)
);

CREATE INDEX IF NOT EXISTS project_reward_tiers_project_idx
  ON public.project_reward_tiers (project_id, sort_order);

COMMENT ON TABLE public.project_reward_tiers IS
  'CAD reward tiers added on RhozeOS when a handed-off project is published.';

ALTER TABLE public.rhozeland_account_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rhozeland_points_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rhozeland_handoff_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_handoff_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_reward_tiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rhozeland_links_own_read ON public.rhozeland_account_links;
CREATE POLICY rhozeland_links_own_read ON public.rhozeland_account_links
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS rhozeland_ledger_own_read ON public.rhozeland_points_ledger;
CREATE POLICY rhozeland_ledger_own_read ON public.rhozeland_points_ledger
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS rhozeland_imports_own_read ON public.rhozeland_handoff_imports;
CREATE POLICY rhozeland_imports_own_read ON public.rhozeland_handoff_imports
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS handoff_files_own_read ON public.project_handoff_files;
CREATE POLICY handoff_files_own_read ON public.project_handoff_files
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS reward_tiers_read ON public.project_reward_tiers;
CREATE POLICY reward_tiers_read ON public.project_reward_tiers
  FOR SELECT TO anon, authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id AND p.is_public = true
    )
  );

-- Default privileges on hosted Supabase can expose new public tables.
-- Read is enough for the browser. Writes stay on the service role.
REVOKE ALL ON public.rhozeland_account_links FROM anon, authenticated;
REVOKE ALL ON public.rhozeland_points_ledger FROM anon, authenticated;
REVOKE ALL ON public.rhozeland_handoff_imports FROM anon, authenticated;
REVOKE ALL ON public.project_handoff_files FROM anon, authenticated;
REVOKE ALL ON public.project_reward_tiers FROM anon, authenticated;

GRANT SELECT ON public.rhozeland_account_links TO authenticated;
GRANT SELECT ON public.rhozeland_points_ledger TO authenticated;
GRANT SELECT ON public.rhozeland_handoff_imports TO authenticated;
GRANT SELECT ON public.project_handoff_files TO authenticated;
GRANT SELECT ON public.project_reward_tiers TO anon, authenticated;

GRANT ALL ON public.rhozeland_account_links TO service_role;
GRANT ALL ON public.rhozeland_points_ledger TO service_role;
GRANT ALL ON public.rhozeland_handoff_imports TO service_role;
GRANT ALL ON public.project_handoff_files TO service_role;
GRANT ALL ON public.project_reward_tiers TO service_role;
