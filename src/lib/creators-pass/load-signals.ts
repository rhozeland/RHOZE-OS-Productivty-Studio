/**
 * Load Creator's Pass signals for the signed-in user only.
 *
 * Every query filters on that user's id. Verification reads status only —
 * never the contact email, review note, wallet, or another person's row.
 * A failed read becomes 0 so one blocked table does not blank the pass.
 */
import { supabase } from "@/integrations/supabase/client";
import { resolvePassTrack, type PassAccountFields } from "./resolve-account";
import { emptySignals } from "./progress";
import type { PassSignals, PassTrackId } from "./types";

export interface CreatorsPassSnapshot {
  /** Null when the profile has no account type yet. */
  track: PassTrackId | null;
  signals: PassSignals;
}

type ProfileRow = PassAccountFields & {
  account_type?: string | null;
  id: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  headline: string | null;
  portfolio_url: string | null;
  location: string | null;
  instagram_url: string | null;
  tiktok_url: string | null;
  twitter_url: string | null;
  youtube_url: string | null;
  spotify_url: string | null;
  soundcloud_url: string | null;
  verification_status: string | null;
  verified_at: string | null;
  featured_tier: string | null;
};

const PROFILE_COLUMNS = [
  "id",
  "account_type",
  "user_type",
  "primary_role",
  "creator_roles",
  "archetype",
  "display_name",
  "bio",
  "avatar_url",
  "headline",
  "portfolio_url",
  "location",
  "instagram_url",
  "tiktok_url",
  "twitter_url",
  "youtube_url",
  "spotify_url",
  "soundcloud_url",
  "verification_status",
  "verified_at",
  "featured_tier",
].join(", ");

async function countOf(run: () => PromiseLike<{ count: number | null; error: { message: string } | null }>): Promise<number> {
  try {
    const { count, error } = await run();
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

function filled(value: string | null | undefined): boolean {
  return !!value && value.trim().length > 0;
}

function profileComplete(profile: ProfileRow): boolean {
  const social = [
    profile.instagram_url,
    profile.tiktok_url,
    profile.twitter_url,
    profile.youtube_url,
    profile.spotify_url,
    profile.soundcloud_url,
    profile.portfolio_url,
  ].some(filled);
  return filled(profile.display_name) && filled(profile.bio) && filled(profile.avatar_url) && social;
}

export async function loadCreatorsPass(userId: string): Promise<CreatorsPassSnapshot> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return { track: null, signals: emptySignals() };
  const profile = data as unknown as ProfileRow;
  const track = resolvePassTrack(profile);
  const signals = emptySignals();

  const [
    follows,
    likes,
    comments,
    shares,
    cheers,
    verifiedBackings,
    anyVerifiedBacking,
    referrals,
    works,
    projects,
    projectUpdates,
    goalsDone,
    milestonesApproved,
    collaborations,
    reviewsReceived,
    jobPosts,
    hires,
    campaigns,
    resources,
    savedOpportunities,
    fundedHoldings,
    openPositions,
    featuredBoosts,
    subscriptions,
    verificationRequest,
    ownCompleted,
    collaboratorRows,
  ] = await Promise.all([
    countOf(() =>
      supabase.from("connections").select("*", { count: "exact", head: true })
        .eq("follower_id", userId).eq("type", "follow"),
    ),
    countOf(() =>
      supabase.from("flow_interactions").select("*", { count: "exact", head: true })
        .eq("user_id", userId).eq("action", "like"),
    ),
    countOf(() =>
      supabase.from("flow_comments").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("flow_reposts").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("project_cheers").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("backings").select("*", { count: "exact", head: true })
        .eq("backer_id", userId).eq("status", "verified"),
    ),
    countOf(() =>
      supabase.from("backings").select("*", { count: "exact", head: true })
        .eq("backer_id", userId).not("verified_at", "is", null),
    ),
    countOf(() =>
      supabase.from("pending_rewards").select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("action_type", "refer_paying_user")
        .in("status", ["pending", "approved"]),
    ),
    countOf(() =>
      supabase.from("works").select("*", { count: "exact", head: true })
        .eq("user_id", userId).is("archived_at", null),
    ),
    countOf(() =>
      supabase.from("projects").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("project_story_updates").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("project_goals").select("*", { count: "exact", head: true })
        .eq("user_id", userId).eq("status", "completed"),
    ),
    countOf(() =>
      supabase.from("project_milestones").select("*", { count: "exact", head: true })
        .eq("proposed_by", userId).in("status", ["approved", "completed", "released"]),
    ),
    countOf(() =>
      supabase.from("project_collaborators").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("reviews").select("*", { count: "exact", head: true }).eq("seller_id", userId),
    ),
    countOf(() =>
      supabase.from("marketplace_listings").select("*", { count: "exact", head: true })
        .eq("user_id", userId).eq("listing_type", "project_request"),
    ),
    countOf(() =>
      supabase.from("listing_inquiries").select("*", { count: "exact", head: true })
        .eq("sender_id", userId).not("project_id", "is", null),
    ),
    countOf(() =>
      supabase.from("events").select("*", { count: "exact", head: true })
        .eq("host_id", userId).in("status", ["published", "completed"]),
    ),
    countOf(() =>
      supabase.from("marketplace_listings").select("*", { count: "exact", head: true })
        .eq("user_id", userId).eq("listing_type", "service"),
    ),
    countOf(() =>
      supabase.from("saved_items").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("coin_holdings").select("*", { count: "exact", head: true })
        .eq("trader_id", userId).gt("sol_invested", 0),
    ),
    countOf(() =>
      supabase.from("coin_holdings").select("*", { count: "exact", head: true })
        .eq("trader_id", userId).gt("balance", 0),
    ),
    countOf(() =>
      supabase.from("featured_boost_purchases").select("*", { count: "exact", head: true }).eq("user_id", userId),
    ),
    countOf(() =>
      supabase.from("creator_subscriptions").select("*", { count: "exact", head: true })
        .eq("subscriber_id", profile.id).in("status", ["active", "trialing", "past_due"]),
    ),
    latestVerificationStatus(userId),
    completedProjectIds(userId),
    collaboratorProjectIds(userId),
  ]);

  const completedIds = new Set<string>(ownCompleted);
  if (collaboratorRows.length > 0) {
    const { data: done, error: doneError } = await supabase
      .from("projects")
      .select("id")
      .in("id", collaboratorRows)
      .eq("status", "completed");
    if (!doneError) {
      for (const row of done ?? []) completedIds.add(row.id);
    }
  }

  const verifiedSupportCount = Math.max(verifiedBackings, anyVerifiedBacking);
  signals.follows = follows;
  signals.engagements = likes + comments;
  signals.shares = shares;
  signals.backings = cheers + verifiedSupportCount;
  signals.verifiedSupports = (verifiedSupportCount > 0 || subscriptions > 0) ? 1 : 0;
  signals.referrals = referrals;
  signals.profileComplete = profileComplete(profile) ? 1 : 0;
  signals.works = works;
  signals.portfolioChallenge = signals.profileComplete === 1 && (filled(profile.portfolio_url) || works > 0) ? 1 : 0;
  signals.investorProfile = track === "investor"
    && filled(profile.display_name)
    && filled(profile.bio)
    && (filled(profile.headline) || filled(profile.location))
    ? 1
    : 0;
  signals.verification = verificationLevel(profile, verificationRequest);
  signals.projects = projects;
  signals.projectUpdates = projectUpdates;
  signals.milestones = goalsDone + milestonesApproved;
  signals.collaborations = collaborations;
  signals.partnerships = collaborations;
  signals.reviewsReceived = reviewsReceived;
  signals.jobPosts = jobPosts;
  signals.hires = hires;
  signals.campaigns = campaigns;
  signals.sponsorships = verifiedSupportCount > 0 ? 1 : 0;
  signals.completedCollabs = completedIds.size;
  signals.resources = resources;
  signals.savedOpportunities = savedOpportunities;
  signals.investments = (verifiedSupportCount > 0 ? 1 : 0) + (fundedHoldings > 0 ? 1 : 0);
  signals.portfolioPositions = openPositions > 0 ? 1 : 0;
  signals.featuredPlacement = filled(profile.featured_tier) || featuredBoosts > 0 ? 1 : 0;

  return { track, signals };
}

async function latestVerificationStatus(userId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from("artist_verification_requests")
      .select("status")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return data.status ?? null;
  } catch {
    return null;
  }
}

async function completedProjectIds(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("projects")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "completed")
      .limit(50);
    if (error || !data) return [];
    return data.map((row) => row.id);
  } catch {
    return [];
  }
}

async function collaboratorProjectIds(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from("project_collaborators")
      .select("project_id")
      .eq("user_id", userId)
      .limit(50);
    if (error || !data) return [];
    return Array.from(new Set(data.map((row) => row.project_id)));
  } catch {
    return [];
  }
}

function verificationLevel(profile: ProfileRow, requestStatus: string | null): number {
  const status = (profile.verification_status ?? "").toLowerCase();
  const request = (requestStatus ?? "").toLowerCase();
  if (status === "verified" || profile.verified_at || request === "approved") return 2;
  if (status === "pending" || request === "pending") return 1;
  return 0;
}
