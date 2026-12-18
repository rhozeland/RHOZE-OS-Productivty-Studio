/**
 * Creator's Pass track types.
 *
 * Points here describe progress on a role track. They use the same amounts
 * as qualifying rows in `rewards-catalog` where an action already exists.
 * Crediting still goes through the reward gate — this module never grants
 * `user_credits` on its own.
 */

export const PASS_TRACK_IDS = ["supporter", "creator", "brand", "investor"] as const;

export type PassTrackId = (typeof PASS_TRACK_IDS)[number];

/** Counts loaded from the signed-in user's own rows. Never another account. */
export const PASS_SIGNAL_KEYS = [
  "follows",
  "engagements",
  "shares",
  "backings",
  "verifiedSupports",
  "referrals",
  "profileComplete",
  "portfolioChallenge",
  "investorProfile",
  /** 0 not started, 1 in review, 2 verified. Own status only. */
  "verification",
  "works",
  "projects",
  "projectUpdates",
  "milestones",
  "collaborations",
  "reviewsReceived",
  "jobPosts",
  "hires",
  "campaigns",
  "sponsorships",
  "completedCollabs",
  "resources",
  "partnerships",
  "savedOpportunities",
  "investments",
  "portfolioPositions",
  "featuredPlacement",
] as const;

export type PassSignalKey = (typeof PASS_SIGNAL_KEYS)[number];

export type PassSignals = Record<PassSignalKey, number>;

export interface PassAction {
  id: string;
  label: string;
  description: string;
  /** $RHOZE-equivalent points per counted unit, or the full award for a threshold. */
  points: number;
  /** Max units that count toward this action. */
  cap: number;
  mode: "per_unit" | "threshold";
  /** Present when a real table can move the bar. */
  signal?: PassSignalKey;
  /**
   * False when the product has no per-user record for the activity.
   * Those actions stay visible and are left out of the point total.
   */
  tracked: boolean;
  href: string;
  cta: string;
  /** `pending_rewards.action_type` when the reward gate already knows this action. */
  rewardAction?: string;
}

export type PassPerkUnlock =
  | { kind: "points"; points: number }
  | { kind: "signal"; signal: PassSignalKey; atLeast: number }
  | { kind: "points_and"; points: number; requires: { signal: PassSignalKey; atLeast: number }[] }
  | { kind: "points_or_signal"; points: number; signal: PassSignalKey; atLeast: number }
  | { kind: "badge"; badgeId: string };

export interface PassPerk {
  id: string;
  label: string;
  description: string;
  unlock: PassPerkUnlock;
}

export interface PassBadge {
  id: string;
  name: string;
  description: string;
  signal?: PassSignalKey;
  atLeast?: number;
  unlockAtPoints?: number;
}

export interface PassTrack {
  id: PassTrackId;
  label: string;
  eyebrow: string;
  summary: string;
  actions: PassAction[];
  perks: PassPerk[];
  badges: PassBadge[];
}
