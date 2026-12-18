-- Public rhozeland.app contribution totals for the Creator Pass leaderboard.
--
-- rhozeland.com ranks people from project `hdlpvcsxyxirywjkhsui`:
--   public.creator_standings()
--   public.community_leaderboard (published_at IS NOT NULL)
-- That project already grants those reads to anon. No change is required there.
--
-- rhozeland.app (`puielauovddatgqvgxdy`) keeps reward credits in
-- public.credit_transactions, which RLS limits to the owner. This function
-- publishes only the summed `type = 'reward'` total for public, active
-- profiles so the /credits Leaderboard tab can place that activity on the
-- same board. Apply it to the rhozeland.app Supabase project:
--
--   supabase db push
--   — or run this file in the SQL editor for project puielauovddatgqvgxdy.
--
-- Until it is applied, /credits still shows the full rhozeland.com board.
-- People already listed there keep those points; this total is only added
-- for public app members who are not already on that board.

CREATE OR REPLACE FUNCTION public.app_contribution_standings()
RETURNS TABLE (
  user_id uuid,
  display_name text,
  username text,
  avatar_url text,
  points bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.user_id,
    COALESCE(NULLIF(btrim(p.display_name), ''), NULLIF(btrim(p.username), ''), 'Creator') AS display_name,
    NULLIF(btrim(p.username), '') AS username,
    p.avatar_url,
    ROUND(COALESCE(SUM(t.amount), 0))::bigint AS points
  FROM public.profiles p
  JOIN public.credit_transactions t
    ON t.user_id = p.user_id
   AND t.type = 'reward'
   AND t.amount > 0
  WHERE p.is_public IS TRUE
    AND COALESCE(p.ban_status, 'active') = 'active'
  GROUP BY p.user_id, p.display_name, p.username, p.avatar_url
  HAVING ROUND(COALESCE(SUM(t.amount), 0)) > 0
  ORDER BY points DESC, display_name
  LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.app_contribution_standings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_contribution_standings() TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.app_contribution_standings() IS
  'Public reward-credit totals for active public rhozeland.app profiles. Merged into the rhozeland.com leaderboard by the Creator Pass Leaderboard tab. Does not expose ledger rows.';
