-- Unified profile system.
-- One profiles row per account. account_type picks the public sections.
-- This migration does not add wallet, payment, contract, applicant, or
-- verification-document columns. Public reads go through get_public_profile.

-- ------------------------------------------------------------
-- 1. Public identity columns on the existing profiles row
-- ------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text,
  ADD COLUMN IF NOT EXISTS website_url text,
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS mission text,
  ADD COLUMN IF NOT EXISTS introduction text,
  ADD COLUMN IF NOT EXISTS investor_kind text,
  ADD COLUMN IF NOT EXISTS investment_interests text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS preferred_stages text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS interests text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS looking_for jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS services jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS experience jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS work_preferences text,
  ADD COLUMN IF NOT EXISTS availability_note text,
  ADD COLUMN IF NOT EXISTS section_visibility jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_type_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_account_type_check
  CHECK (account_type IS NULL OR account_type IN ('creator', 'supporter', 'brand', 'investor'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_investor_kind_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_investor_kind_check
  CHECK (investor_kind IS NULL OR investor_kind IN ('individual', 'organization'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_services_is_array;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_services_is_array
  CHECK (jsonb_typeof(services) = 'array');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_experience_is_array;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_experience_is_array
  CHECK (jsonb_typeof(experience) = 'array');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_looking_for_is_object;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_looking_for_is_object
  CHECK (jsonb_typeof(looking_for) = 'object');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_section_visibility_is_object;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_section_visibility_is_object
  CHECK (jsonb_typeof(section_visibility) = 'object');

UPDATE public.profiles
SET account_type = CASE
  WHEN user_type IN ('creator', 'musician') THEN 'creator'
  WHEN user_type = 'brand' THEN 'brand'
  WHEN user_type = 'investor' OR primary_role = 'investor' THEN 'investor'
  ELSE 'supporter'
END
WHERE account_type IS NULL;

CREATE OR REPLACE FUNCTION public.scrub_private_json(_value jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  k text;
  v jsonb;
  result jsonb;
  denied text[] := ARRAY[
    'wallet', 'wallet_address', 'wallet_locked', 'amount', 'amounts',
    'investment_amount', 'terms', 'agreement', 'contract', 'contracts',
    'escrow', 'escrowed_credits', 'released_credits', 'budget', 'total_budget',
    'pitch_ask_cad', 'platform_fee_bps_override', 'ssn', 'verification_document',
    'applicant', 'applicants', 'contact_info', 'shipping_address',
    'shipping_address_line1', 'shipping_address_line2', 'shipping_city',
    'shipping_state', 'shipping_zip', 'shipping_country'
  ];
BEGIN
  IF _value IS NULL OR jsonb_typeof(_value) = 'null' THEN
    RETURN 'null'::jsonb;
  ELSIF jsonb_typeof(_value) = 'array' THEN
    SELECT COALESCE(jsonb_agg(public.scrub_private_json(elem)), '[]'::jsonb)
      INTO result
    FROM jsonb_array_elements(_value) AS elem;
    RETURN result;
  ELSIF jsonb_typeof(_value) = 'object' THEN
    result := '{}'::jsonb;
    FOR k, v IN SELECT key, value FROM jsonb_each(_value)
    LOOP
      IF NOT (k = ANY (denied)) THEN
        result := result || jsonb_build_object(k, public.scrub_private_json(v));
      END IF;
    END LOOP;
    RETURN result;
  ELSE
    RETURN _value;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.fill_profile_account_type()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.account_type IS NULL THEN
    NEW.account_type := CASE
      WHEN NEW.user_type IN ('creator', 'musician') THEN 'creator'
      WHEN NEW.user_type = 'brand' THEN 'brand'
      WHEN NEW.user_type = 'investor' OR NEW.primary_role = 'investor' THEN 'investor'
      ELSE 'supporter'
    END;
  END IF;
  NEW.services := public.scrub_private_json(COALESCE(NEW.services, '[]'::jsonb));
  NEW.experience := public.scrub_private_json(COALESCE(NEW.experience, '[]'::jsonb));
  NEW.looking_for := public.scrub_private_json(COALESCE(NEW.looking_for, '{}'::jsonb));
  NEW.section_visibility := public.scrub_private_json(COALESCE(NEW.section_visibility, '{}'::jsonb));
  IF jsonb_typeof(NEW.services) <> 'array' THEN
    NEW.services := '[]'::jsonb;
  END IF;
  IF jsonb_typeof(NEW.experience) <> 'array' THEN
    NEW.experience := '[]'::jsonb;
  END IF;
  IF jsonb_typeof(NEW.looking_for) <> 'object' THEN
    NEW.looking_for := '{}'::jsonb;
  END IF;
  IF jsonb_typeof(NEW.section_visibility) <> 'object' THEN
    NEW.section_visibility := '{}'::jsonb;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS fill_profile_account_type_trg ON public.profiles;
CREATE TRIGGER fill_profile_account_type_trg
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.fill_profile_account_type();

-- Managers may edit a brand profile. They cannot rewrite private columns
-- or change the account type. Owners and admins are unchanged.
CREATE OR REPLACE FUNCTION public.guard_profile_private_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  is_owner boolean := actor IS NOT NULL AND actor = OLD.user_id;
  is_admin boolean := actor IS NOT NULL AND public.has_role(actor, 'admin'::public.app_role);
BEGIN
  IF is_owner OR is_admin OR actor IS NULL THEN
    RETURN NEW;
  END IF;
  NEW.account_type := OLD.account_type;
  NEW.user_type := OLD.user_type;
  NEW.wallet_address := OLD.wallet_address;
  NEW.wallet_locked := OLD.wallet_locked;
  NEW.shipping_address_line1 := OLD.shipping_address_line1;
  NEW.shipping_address_line2 := OLD.shipping_address_line2;
  NEW.shipping_city := OLD.shipping_city;
  NEW.shipping_country := OLD.shipping_country;
  NEW.shipping_state := OLD.shipping_state;
  NEW.shipping_zip := OLD.shipping_zip;
  NEW.ban_reason := OLD.ban_reason;
  NEW.ban_status := OLD.ban_status;
  NEW.banned_at := OLD.banned_at;
  NEW.email_notif_inquiries := OLD.email_notif_inquiries;
  NEW.email_notif_messages := OLD.email_notif_messages;
  NEW.email_notif_purchases := OLD.email_notif_purchases;
  NEW.email_notif_reviews := OLD.email_notif_reviews;
  NEW.ar_splitter_address := OLD.ar_splitter_address;
  NEW.ar_splitter_share_bps := OLD.ar_splitter_share_bps;
  NEW.token_mint_address := OLD.token_mint_address;
  NEW.token_ticker := OLD.token_ticker;
  NEW.token_mint_address_pending := OLD.token_mint_address_pending;
  NEW.token_ticker_pending := OLD.token_ticker_pending;
  NEW.token_review_note := OLD.token_review_note;
  NEW.token_reviewed_at := OLD.token_reviewed_at;
  NEW.token_submission_status := OLD.token_submission_status;
  NEW.token_submitted_at := OLD.token_submitted_at;
  NEW.verification_status := OLD.verification_status;
  NEW.verified_at := OLD.verified_at;
  NEW.verified_pro_at := OLD.verified_pro_at;
  NEW.dashboard_layout := OLD.dashboard_layout;
  NEW.dock_config := OLD.dock_config;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_private_columns_trg ON public.profiles;
CREATE TRIGGER guard_profile_private_columns_trg
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_profile_private_columns();

CREATE INDEX IF NOT EXISTS idx_profiles_account_type ON public.profiles (account_type);

GRANT SELECT (
  account_type, website_url, industry, mission, introduction, investor_kind,
  investment_interests, preferred_stages, interests, looking_for, services,
  experience, work_preferences, availability_note, section_visibility
) ON public.profiles TO anon, authenticated;

-- ------------------------------------------------------------
-- 2. Who may edit an organization profile
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profile_managers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_user_id uuid NOT NULL,
  manager_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_user_id, manager_user_id)
);

ALTER TABLE public.profile_managers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_manage_profile(_profile_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND (
      auth.uid() = _profile_user_id
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
      OR EXISTS (
        SELECT 1
        FROM public.profile_managers m
        WHERE m.profile_user_id = _profile_user_id
          AND m.manager_user_id = auth.uid()
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_manage_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_profile(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Profile owner manages manager list" ON public.profile_managers;
CREATE POLICY "Profile owner manages manager list"
ON public.profile_managers
FOR ALL
TO authenticated
USING (auth.uid() = profile_user_id OR auth.uid() = manager_user_id)
WITH CHECK (auth.uid() = profile_user_id);

DROP POLICY IF EXISTS "Managers can update brand profiles" ON public.profiles;
CREATE POLICY "Managers can update brand profiles"
ON public.profiles
FOR UPDATE
TO authenticated
USING (
  account_type = 'brand'
  AND EXISTS (
    SELECT 1 FROM public.profile_managers m
    WHERE m.profile_user_id = profiles.user_id
      AND m.manager_user_id = auth.uid()
  )
)
WITH CHECK (
  account_type = 'brand'
  AND EXISTS (
    SELECT 1 FROM public.profile_managers m
    WHERE m.profile_user_id = profiles.user_id
      AND m.manager_user_id = auth.uid()
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_managers TO authenticated;
GRANT ALL ON public.profile_managers TO service_role;

-- ------------------------------------------------------------
-- 3. Public team, partnerships, and disclosed project links.
--    No amounts, terms, contracts, or applicant rows.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profile_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_user_id uuid NOT NULL,
  member_user_id uuid,
  display_name text NOT NULL,
  role_title text,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profile_partnerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_user_id uuid NOT NULL,
  partner_name text NOT NULL,
  partner_user_id uuid,
  project_id uuid,
  summary text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profile_public_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_user_id uuid NOT NULL,
  project_id uuid,
  title text NOT NULL,
  summary text,
  relationship text NOT NULL DEFAULT 'supported'
    CHECK (relationship IN ('supported', 'investment', 'partnership')),
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profile_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_partnerships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_public_projects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public team members are readable" ON public.profile_team_members;
CREATE POLICY "Public team members are readable"
ON public.profile_team_members
FOR SELECT
TO anon, authenticated
USING (is_public = true OR public.can_manage_profile(profile_user_id));

DROP POLICY IF EXISTS "Managers write team members" ON public.profile_team_members;
CREATE POLICY "Managers write team members"
ON public.profile_team_members
FOR ALL
TO authenticated
USING (public.can_manage_profile(profile_user_id))
WITH CHECK (public.can_manage_profile(profile_user_id));

DROP POLICY IF EXISTS "Public partnerships are readable" ON public.profile_partnerships;
CREATE POLICY "Public partnerships are readable"
ON public.profile_partnerships
FOR SELECT
TO anon, authenticated
USING (is_public = true OR public.can_manage_profile(profile_user_id));

DROP POLICY IF EXISTS "Managers write partnerships" ON public.profile_partnerships;
CREATE POLICY "Managers write partnerships"
ON public.profile_partnerships
FOR ALL
TO authenticated
USING (public.can_manage_profile(profile_user_id))
WITH CHECK (public.can_manage_profile(profile_user_id));

DROP POLICY IF EXISTS "Disclosed projects are readable" ON public.profile_public_projects;
CREATE POLICY "Disclosed projects are readable"
ON public.profile_public_projects
FOR SELECT
TO anon, authenticated
USING (is_public = true OR public.can_manage_profile(profile_user_id));

DROP POLICY IF EXISTS "Managers write disclosed projects" ON public.profile_public_projects;
CREATE POLICY "Managers write disclosed projects"
ON public.profile_public_projects
FOR ALL
TO authenticated
USING (public.can_manage_profile(profile_user_id))
WITH CHECK (public.can_manage_profile(profile_user_id));

GRANT SELECT ON public.profile_team_members, public.profile_partnerships, public.profile_public_projects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profile_team_members, public.profile_partnerships, public.profile_public_projects TO authenticated;
GRANT ALL ON public.profile_team_members, public.profile_partnerships, public.profile_public_projects TO service_role;

-- ------------------------------------------------------------
-- 4. Saved items stay private unless shared onto the profile
-- ------------------------------------------------------------
ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS shared_to_profile boolean NOT NULL DEFAULT false;

DROP POLICY IF EXISTS "Anyone can view saves shared to a profile" ON public.saved_items;
CREATE POLICY "Anyone can view saves shared to a profile"
ON public.saved_items
FOR SELECT
TO anon, authenticated
USING (shared_to_profile = true);

GRANT UPDATE ON public.saved_items TO authenticated;

DROP POLICY IF EXISTS "Users update own saved items" ON public.saved_items;
CREATE POLICY "Users update own saved items"
ON public.saved_items
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 5. Public profile RPC. Wallet and shipping stay out.
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_profile(uuid);

CREATE FUNCTION public.get_public_profile(_user_id uuid)
RETURNS TABLE(
  id uuid,
  user_id uuid,
  display_name text,
  username text,
  avatar_url text,
  bio text,
  headline text,
  introduction text,
  location text,
  skills text[],
  mediums text[],
  interests text[],
  creator_roles text[],
  archetype text,
  available boolean,
  availability_note text,
  is_public boolean,
  banner_url text,
  banner_gradient text,
  profile_background text,
  portfolio_url text,
  website_url text,
  instagram_url text,
  tiktok_url text,
  twitter_url text,
  youtube_url text,
  spotify_url text,
  soundcloud_url text,
  bandcamp_url text,
  show_flow_posts boolean,
  show_offerings boolean,
  show_public_boards boolean,
  show_seller_stats boolean,
  profile_layout jsonb,
  account_type text,
  user_type text,
  primary_role text,
  investor_kind text,
  industry text,
  mission text,
  investment_interests text[],
  preferred_stages text[],
  looking_for jsonb,
  services jsonb,
  experience jsonb,
  work_preferences text,
  section_visibility jsonb,
  verification_status text,
  verified_at timestamptz,
  verified_pro_at timestamptz,
  region_code text,
  dm_subscribers_only boolean,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- PUBLIC_PROFILE_SELECT_BEGIN
  SELECT
    p.id, p.user_id, p.display_name, p.username, p.avatar_url, p.bio, p.headline,
    p.introduction, p.location, p.skills, p.mediums, p.interests, p.creator_roles,
    p.archetype, p.available, p.availability_note, p.is_public, p.banner_url,
    p.banner_gradient, p.profile_background, p.portfolio_url, p.website_url,
    p.instagram_url, p.tiktok_url, p.twitter_url, p.youtube_url, p.spotify_url,
    p.soundcloud_url, p.bandcamp_url, p.show_flow_posts, p.show_offerings,
    p.show_public_boards, p.show_seller_stats, p.profile_layout, p.account_type,
    p.user_type, p.primary_role, p.investor_kind, p.industry, p.mission,
    p.investment_interests, p.preferred_stages, p.looking_for, p.services,
    p.experience, p.work_preferences, p.section_visibility, p.verification_status,
    p.verified_at, p.verified_pro_at, p.region_code, p.dm_subscribers_only,
    p.created_at, p.updated_at
  -- PUBLIC_PROFILE_SELECT_END
  FROM public.profiles p
  WHERE p.user_id = _user_id
    AND (
      COALESCE(p.ban_status, 'active') = 'active'
      OR auth.uid() = _user_id
    );
$$;

REVOKE ALL ON FUNCTION public.get_public_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profile(uuid) TO anon, authenticated, service_role;

COMMENT ON TABLE public.profile_public_projects IS
  'Projects an account has chosen to disclose. No amounts, terms, or agreements.';
COMMENT ON TABLE public.profile_partnerships IS
  'Public partnership names. Not contracts or spend.';
COMMENT ON TABLE public.profile_team_members IS
  'Public organization team names. Not applicants.';
