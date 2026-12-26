/**
 * Unified profile account model.
 *
 * One `profiles` row per person or organization. `account_type` chooses
 * which public sections render. Private money, wallet, contract, applicant,
 * and verification-document fields are not part of this model.
 */

export const ACCOUNT_TYPES = ["creator", "supporter", "brand", "investor"] as const;

/** Account types a person can pick on a public profile. Investor stays stored. */
export const PUBLIC_ACCOUNT_TYPES = ["creator", "supporter", "brand"] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export type ProfileSectionId =
  | "overview"
  | "portfolio"
  | "projects"
  | "looking_for"
  | "services"
  | "achievements"
  | "following"
  | "supported"
  | "saved"
  | "activity"
  | "opportunities"
  | "collaborations"
  | "partnerships"
  | "team"
  | "interests";

export const ACCOUNT_LABEL: Record<AccountType, string> = {
  creator: "Creator",
  supporter: "Supporter",
  brand: "Brand",
  investor: "Investor",
};

export const SECTION_LABEL: Record<ProfileSectionId, string> = {
  overview: "Overview",
  portfolio: "Portfolio",
  projects: "Projects",
  looking_for: "Looking for",
  services: "Services",
  achievements: "Achievements",
  following: "Following",
  supported: "Supported",
  saved: "Saved",
  activity: "Activity",
  opportunities: "Opportunities",
  collaborations: "Collaborations",
  partnerships: "Partnerships",
  team: "Team",
  interests: "Interests",
};

export const SECTIONS_BY_ACCOUNT: Record<AccountType, ProfileSectionId[]> = {
  creator: ["overview", "portfolio", "projects", "looking_for", "services", "achievements"],
  supporter: ["overview", "following", "supported", "saved", "activity", "achievements"],
  brand: ["overview", "opportunities", "collaborations", "partnerships", "supported", "team", "achievements"],
  investor: ["overview", "portfolio", "interests", "supported", "activity", "achievements"],
};

/** Columns the public profile RPC is allowed to return. */
export const PUBLIC_PROFILE_COLUMNS = [
  "id",
  "user_id",
  "display_name",
  "username",
  "avatar_url",
  "bio",
  "headline",
  "introduction",
  "location",
  "skills",
  "mediums",
  "interests",
  "creator_roles",
  "archetype",
  "available",
  "availability_note",
  "is_public",
  "banner_url",
  "banner_gradient",
  "profile_background",
  "portfolio_url",
  "website_url",
  "instagram_url",
  "tiktok_url",
  "twitter_url",
  "youtube_url",
  "spotify_url",
  "soundcloud_url",
  "bandcamp_url",
  "show_flow_posts",
  "show_offerings",
  "show_public_boards",
  "show_seller_stats",
  "profile_layout",
  "account_type",
  "user_type",
  "primary_role",
  "investor_kind",
  "industry",
  "mission",
  "investment_interests",
  "preferred_stages",
  "looking_for",
  "services",
  "experience",
  "work_preferences",
  "section_visibility",
  "verification_status",
  "verified_at",
  "verified_pro_at",
  "region_code",
  "dm_subscribers_only",
  "created_at",
  "updated_at",
] as const;

/**
 * Never select these on a public profile. Kept here so the RPC test and the
 * client sanitizer share one denylist.
 */
export const PRIVATE_PROFILE_KEYS = [
  "wallet_address",
  "wallet_locked",
  "shipping_address_line1",
  "shipping_address_line2",
  "shipping_city",
  "shipping_state",
  "shipping_zip",
  "shipping_country",
  "ban_reason",
  "email_notif_messages",
  "email_notif_inquiries",
  "email_notif_purchases",
  "email_notif_reviews",
  "ar_splitter_address",
  "ar_splitter_share_bps",
  "token_mint_address_pending",
  "token_ticker_pending",
  "token_review_note",
  "token_submission_status",
  "total_budget",
  "pitch_ask_cad",
  "platform_fee_bps_override",
  "escrowed_credits",
  "released_credits",
  "amount",
  "investment_amount",
  "terms",
  "agreement",
  "contract",
  "contracts",
  "verification_document",
  "ssn",
  "contact_info",
  "applicant",
  "applicants",
] as const;

const PRIVATE_KEY_SET = new Set<string>(PRIVATE_PROFILE_KEYS);

export type PublicService = {
  id: string;
  title: string;
  summary?: string;
  rate_label?: string;
  available?: boolean;
};

export type PublicExperience = {
  id: string;
  title: string;
  org?: string;
  period?: string;
  summary?: string;
};

export type LookingFor = {
  collaborations?: string;
  team?: string;
  funding?: string;
  partnerships?: string;
  opportunities?: string;
};

export type PublicProfileLike = {
  account_type?: string | null;
  user_type?: string | null;
  primary_role?: string | null;
  display_name?: string | null;
  username?: string | null;
  bio?: string | null;
  headline?: string | null;
  introduction?: string | null;
  location?: string | null;
  industry?: string | null;
  mission?: string | null;
  investor_kind?: string | null;
  skills?: string[] | null;
  mediums?: string[] | null;
  interests?: string[] | null;
  creator_roles?: string[] | null;
  investment_interests?: string[] | null;
  preferred_stages?: string[] | null;
  available?: boolean | null;
  availability_note?: string | null;
  website_url?: string | null;
  work_preferences?: string | null;
  looking_for?: unknown;
  services?: unknown;
  experience?: unknown;
  section_visibility?: unknown;
  show_offerings?: boolean | null;
  dm_subscribers_only?: boolean | null;
  banner_url?: string | null;
  avatar_url?: string | null;
  verification_status?: string | null;
  verified_pro_at?: string | null;
  created_at?: string | null;
};

export function isAccountType(value: unknown): value is AccountType {
  return typeof value === "string" && (ACCOUNT_TYPES as readonly string[]).includes(value);
}

/**
 * Resolve the public account type.
 * Missing fields (pre-migration RPC) return "legacy" so the existing
 * creator canvas stays in place until `account_type` is backfilled.
 */
export function resolveAccountType(profile: PublicProfileLike | null | undefined): AccountType | "legacy" {
  if (!profile) return "legacy";
  if (isAccountType(profile.account_type)) return profile.account_type;
  if (profile.user_type === "creator" || profile.user_type === "musician") return "creator";
  if (profile.user_type === "fan" || profile.user_type === "supporter") return "supporter";
  if (profile.user_type === "brand") return "brand";
  if (profile.user_type === "investor" || profile.primary_role === "investor") return "investor";
  return "legacy";
}

/** Opt-in sections stay hidden until the account turns them on. */
export function sectionDefaultsPublic(account: AccountType, section: ProfileSectionId): boolean {
  if (account === "investor" && (section === "portfolio" || section === "supported" || section === "activity")) {
    return false;
  }
  if (account === "supporter" && (section === "saved" || section === "activity")) {
    return false;
  }
  if (account === "brand" && section === "team") return false;
  if (account === "creator" && section === "services") return true;
  return true;
}

export function readVisibility(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, boolean> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry === "boolean") out[key] = entry;
  }
  return out;
}

export function isSectionVisible(
  account: AccountType,
  section: ProfileSectionId,
  visibility: unknown,
  isManager: boolean,
): boolean {
  if (isManager) return true;
  const map = readVisibility(visibility);
  if (typeof map[section] === "boolean") return map[section];
  return sectionDefaultsPublic(account, section);
}

export function visibleSections(
  account: AccountType,
  visibility: unknown,
  isManager: boolean,
): ProfileSectionId[] {
  return SECTIONS_BY_ACCOUNT[account].filter((section) =>
    isSectionVisible(account, section, visibility, isManager),
  );
}

const TAB_ALIASES: Record<string, ProfileSectionId> = {
  works: "portfolio",
  projects: "projects",
  supporting: "supported",
  opportunities: "opportunities",
  reposts: "activity",
  updates: "activity",
  overview: "overview",
  portfolio: "portfolio",
  looking_for: "looking_for",
  services: "services",
  achievements: "achievements",
  following: "following",
  supported: "supported",
  saved: "saved",
  activity: "activity",
  collaborations: "collaborations",
  partnerships: "partnerships",
  team: "team",
  interests: "interests",
};

export function normalizeProfileTab(value: string | null | undefined): ProfileSectionId | null {
  if (!value) return null;
  return TAB_ALIASES[value] ?? null;
}

export function profileCategoryLabels(profile: PublicProfileLike, account: AccountType | "legacy"): string[] {
  const take = (values: Array<string | null | undefined>) => {
    const seen = new Set<string>();
    const labels: string[] = [];
    for (const value of values) {
      const label = (value || "").trim();
      if (!label || seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      labels.push(label);
      if (labels.length === 4) break;
    }
    return labels;
  };

  if (account === "brand") return take([profile.industry, ...(profile.mediums ?? [])]);
  if (account === "investor") return take([...(profile.investment_interests ?? []), ...(profile.preferred_stages ?? [])]);
  if (account === "supporter") return take([...(profile.interests ?? []), ...(profile.mediums ?? [])]);
  return take([...(profile.creator_roles ?? []), ...(profile.skills ?? []), ...(profile.mediums ?? [])]);
}

export function sanitizePublicPayload<T>(value: T): T {
  return stripPrivate(value) as T;
}

function stripPrivate(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripPrivate);
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (PRIVATE_KEY_SET.has(key)) continue;
    out[key] = stripPrivate(entry);
  }
  return out;
}

export function asServices(value: unknown): PublicService[] {
  const clean = sanitizePublicPayload(value);
  if (!Array.isArray(clean)) return [];
  return clean.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.title !== "string" || !item.title.trim()) return [];
    return [{
      id: typeof item.id === "string" ? item.id : item.title,
      title: item.title.trim(),
      summary: typeof item.summary === "string" ? item.summary : undefined,
      rate_label: typeof item.rate_label === "string" ? item.rate_label : undefined,
      available: typeof item.available === "boolean" ? item.available : undefined,
    }];
  });
}

export function asExperience(value: unknown): PublicExperience[] {
  const clean = sanitizePublicPayload(value);
  if (!Array.isArray(clean)) return [];
  return clean.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    if (typeof item.title !== "string" || !item.title.trim()) return [];
    return [{
      id: typeof item.id === "string" ? item.id : item.title,
      title: item.title.trim(),
      org: typeof item.org === "string" ? item.org : undefined,
      period: typeof item.period === "string" ? item.period : undefined,
      summary: typeof item.summary === "string" ? item.summary : undefined,
    }];
  });
}

export function asLookingFor(value: unknown): LookingFor {
  const clean = sanitizePublicPayload(value);
  if (!clean || typeof clean !== "object" || Array.isArray(clean)) return {};
  const source = clean as Record<string, unknown>;
  const pick = (key: keyof LookingFor) => (typeof source[key] === "string" ? (source[key] as string) : undefined);
  return {
    collaborations: pick("collaborations"),
    team: pick("team"),
    funding: pick("funding"),
    partnerships: pick("partnerships"),
    opportunities: pick("opportunities"),
  };
}

export function messagesOpen(profile: PublicProfileLike, isFollowing: boolean, isOwnProfile: boolean): boolean {
  if (isOwnProfile) return false;
  if (profile.dm_subscribers_only && !isFollowing) return false;
  return true;
}
