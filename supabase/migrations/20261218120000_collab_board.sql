-- Public collab board. Returns active collaboration listings without
-- contact details (emails, links, phone numbers stay in contact_info).
-- The client still reads marketplace_listings directly when this function
-- has not been applied yet.

CREATE OR REPLACE FUNCTION public.collab_board()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  title text,
  description text,
  category text,
  tags text[],
  price numeric,
  currency text,
  listing_type text,
  terms text,
  created_at timestamptz,
  updated_at timestamptz,
  cover_url text,
  poster_name text,
  poster_avatar text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    l.id,
    l.user_id,
    l.title,
    l.description,
    l.category,
    l.tags,
    l.price,
    l.currency,
    l.listing_type,
    CASE
      WHEN l.contact_info IS NULL THEN NULL
      WHEN btrim(l.contact_info) = '' THEN NULL
      WHEN l.contact_info ~* '@|https?://|www\.|[0-9]{3}[-. )]*[0-9]{3}[-. ]*[0-9]{4}' THEN NULL
      ELSE left(btrim(l.contact_info), 160)
    END AS terms,
    l.created_at,
    l.updated_at,
    l.cover_url,
    COALESCE(NULLIF(btrim(p.display_name), ''), NULLIF(btrim(p.username), '')) AS poster_name,
    p.avatar_url AS poster_avatar
  FROM public.marketplace_listings l
  LEFT JOIN public.profiles p
    ON p.user_id = l.user_id
   AND COALESCE(p.is_public, true) = true
   AND COALESCE(p.ban_status, 'active') = 'active'
  WHERE l.is_active = true
    AND (
      l.listing_type IN ('service', 'project_request', 'collaboration')
      OR l.category IN ('collab_jobs', 'collab_brand', 'collab_partners', 'collab_creative', 'collab_looking')
      OR 'rhoze-collab' = ANY (COALESCE(l.tags, ARRAY[]::text[]))
    )
  ORDER BY l.created_at DESC
  LIMIT 80;
$$;

REVOKE ALL ON FUNCTION public.collab_board() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.collab_board() TO anon, authenticated;
