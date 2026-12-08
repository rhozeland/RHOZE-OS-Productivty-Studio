-- Pitch fields, a tokenize switch, and the trending feed for Rhozeland Backer.
-- Linking a mint does not create or sell a token. The feed only lists public projects.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS backer_tokenized boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pitch_ask_cad numeric,
  ADD COLUMN IF NOT EXISTS pitch_media_url text,
  ADD COLUMN IF NOT EXISTS backer_view_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_pitch_ask_cad_nonneg;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_pitch_ask_cad_nonneg
  CHECK (pitch_ask_cad IS NULL OR pitch_ask_cad >= 0);

COMMENT ON COLUMN public.projects.backer_tokenized IS
  'When true, Rhozeland Backer shows the CoinGecko dashboard for linked_token_mint. No minting.';
COMMENT ON COLUMN public.projects.pitch_ask_cad IS
  'CAD goal shown on the pitch card. USD and SOL are quoted from CoinGecko.';

-- One view per open of the desk. Clients cannot set the counter themselves.
CREATE OR REPLACE FUNCTION public.bump_backer_view(_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.projects
  SET backer_view_count = backer_view_count + 1
  WHERE id = _project_id
    AND is_public = true;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_backer_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bump_backer_view(uuid) TO anon, authenticated;

-- trending score = verified backings in 7 days * 5 + views.
-- Keep this in step with trendingScore() in backer-math.ts.
CREATE OR REPLACE FUNCTION public.backer_trending_feed()
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  pitch_ask_cad numeric,
  pitch_media_url text,
  cover_image_url text,
  linked_token_mint text,
  linked_token_ticker text,
  backer_tokenized boolean,
  devnet_treasury text,
  view_count integer,
  backing_count bigint,
  backed_sol numeric,
  trending_score numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.title,
    p.description,
    p.pitch_ask_cad,
    p.pitch_media_url,
    p.cover_image_url,
    p.linked_token_mint,
    p.linked_token_ticker,
    p.backer_tokenized,
    p.devnet_treasury,
    p.backer_view_count AS view_count,
    COALESCE(b.cnt, 0) AS backing_count,
    COALESCE(b.sol, 0) AS backed_sol,
    (COALESCE(b.cnt, 0) * 5 + p.backer_view_count)::numeric AS trending_score
  FROM public.projects p
  LEFT JOIN (
    SELECT project_id, count(*) AS cnt, sum(amount_sol) AS sol
    FROM public.backings
    WHERE status = 'verified'
      AND created_at > now() - interval '7 days'
    GROUP BY project_id
  ) b ON b.project_id = p.id
  WHERE p.is_public = true
  ORDER BY trending_score DESC, p.updated_at DESC
  LIMIT 40;
$$;

REVOKE ALL ON FUNCTION public.backer_trending_feed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.backer_trending_feed() TO anon, authenticated;
