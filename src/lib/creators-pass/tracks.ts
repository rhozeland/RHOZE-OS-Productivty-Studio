/**
 * Role tracks for the Creator's Pass.
 *
 * One module owns earn actions, perk unlocks, and achievement badges for
 * Fan / Supporter, Creator, Brand, and Investor. The `/credits` tabs
 * (My Pass, Top up, Activity, How it works) and the Leaderboard keep
 * their own data — this file does not replace `REWARDS_CATALOG`.
 */
import type { PassAction, PassBadge, PassPerk, PassTrack, PassTrackId } from "./types";

const refer = (id = "refer-friends"): PassAction => ({
  id,
  label: "Refer friends",
  description: "A friend you refer is counted when the reward gate records the referral.",
  points: 100,
  cap: 3,
  mode: "per_unit",
  signal: "referrals",
  tracked: true,
  href: "/settings#referrals",
  cta: "Invite",
  rewardAction: "refer_paying_user",
});

const FAN_ACTIONS: PassAction[] = [
  {
    id: "follow-creators",
    label: "Follow creators",
    description: "Follow artists you want to keep up with.",
    points: 5,
    cap: 10,
    mode: "per_unit",
    signal: "follows",
    tracked: true,
    href: "/explore/creators",
    cta: "Find creators",
    rewardAction: "follow_artist",
  },
  {
    id: "engage-content",
    label: "Engage with creator content",
    description: "Likes and comments on releases and Flow posts.",
    points: 2,
    cap: 10,
    mode: "per_unit",
    signal: "engagements",
    tracked: true,
    href: "/flow",
    cta: "Open Flow",
    rewardAction: "like_work",
  },
  {
    id: "share-projects",
    label: "Share projects and releases",
    description: "Repost a project or release so more people see it.",
    points: 5,
    cap: 5,
    mode: "per_unit",
    signal: "shares",
    tracked: true,
    href: "/flow",
    cta: "Share",
  },
  {
    id: "back-projects",
    label: "Back creator projects",
    description: "Cheer a project or complete a verified backing.",
    points: 25,
    cap: 1,
    mode: "threshold",
    signal: "backings",
    tracked: true,
    href: "/backer",
    cta: "Back a project",
  },
  refer(),
  {
    id: "loyalty-rewards",
    label: "Earn loyalty rewards",
    description: "Verified support only — a cleared backing or an active subscription. Pending payments do not count.",
    points: 25,
    cap: 1,
    mode: "threshold",
    signal: "verifiedSupports",
    tracked: true,
    href: "/backer",
    cta: "Support",
  },
];

const FAN_BADGES: PassBadge[] = [
  { id: "fan-first-follow", name: "First follow", description: "You followed a creator.", signal: "follows", atLeast: 1 },
  { id: "fan-regular", name: "Regular", description: "You keep showing up on creator posts.", signal: "engagements", atLeast: 5 },
  { id: "fan-signal", name: "Signal booster", description: "You shared a project or release.", signal: "shares", atLeast: 1 },
  { id: "fan-supporter", name: "Supporter", description: "You backed a creator project.", signal: "backings", atLeast: 1 },
  { id: "fan-loyal", name: "Loyal supporter", description: "A support activity cleared verification.", signal: "verifiedSupports", atLeast: 1 },
  { id: "fan-connector", name: "Connector", description: "A referral was recorded for you.", signal: "referrals", atLeast: 1 },
];

const FAN_PERKS: PassPerk[] = [
  {
    id: "fan-badges",
    label: "Unlock supporter badges",
    description: "Supporter badges appear on this pass after a real backing or cheer.",
    unlock: { kind: "badge", badgeId: "fan-supporter" },
  },
  {
    id: "fan-loyalty",
    label: "Loyalty rewards",
    description: "Opens after a verified backing or an active subscription. Unverified payments stay off this perk.",
    unlock: { kind: "signal", signal: "verifiedSupports", atLeast: 1 },
  },
];

const CREATOR_ACTIONS: PassAction[] = [
  {
    id: "profile-portfolio",
    label: "Complete profile and portfolio challenges",
    description: "Display name, bio, avatar, a social link, and at least one work or portfolio URL.",
    points: 25,
    cap: 1,
    mode: "threshold",
    signal: "portfolioChallenge",
    tracked: true,
    href: "/settings",
    cta: "Finish profile",
    rewardAction: "complete_profile",
  },
  refer(),
  {
    id: "publish-projects",
    label: "Publish projects",
    description: "Projects you own on your studio.",
    points: 15,
    cap: 3,
    mode: "per_unit",
    signal: "projects",
    tracked: true,
    href: "/studio",
    cta: "Open studio",
  },
  {
    id: "project-updates",
    label: "Publish project updates",
    description: "Story updates posted on your projects.",
    points: 10,
    cap: 5,
    mode: "per_unit",
    signal: "projectUpdates",
    tracked: true,
    href: "/studio",
    cta: "Post an update",
  },
  {
    id: "upload-works",
    label: "Upload creative works",
    description: "Works saved to your account. Archived works are not counted.",
    points: 10,
    cap: 5,
    mode: "per_unit",
    signal: "works",
    tracked: true,
    href: "/portfolio",
    cta: "Upload",
    rewardAction: "upload_work",
  },
  {
    id: "milestones",
    label: "Complete project milestones",
    description: "Goals you completed, or milestones you proposed that were approved.",
    points: 20,
    cap: 3,
    mode: "per_unit",
    signal: "milestones",
    tracked: true,
    href: "/studio",
    cta: "View milestones",
    rewardAction: "milestone_approved",
  },
  {
    id: "collaborate",
    label: "Collaborate with other creators",
    description: "Projects where you are listed as a collaborator.",
    points: 15,
    cap: 3,
    mode: "per_unit",
    signal: "collaborations",
    tracked: true,
    href: "/messages?tab=projects",
    cta: "Open projects",
  },
  {
    id: "verified-reviews",
    label: "Receive verified reviews",
    description: "Reviews left on your listings. Only reviews on your seller account count.",
    points: 3,
    cap: 5,
    mode: "per_unit",
    signal: "reviewsReceived",
    tracked: true,
    href: "/marketplace",
    cta: "View listings",
    rewardAction: "review_received",
  },
];

const CREATOR_BADGES: PassBadge[] = [
  { id: "creator-portfolio", name: "Portfolio set", description: "Profile and portfolio challenges are done.", signal: "portfolioChallenge", atLeast: 1 },
  { id: "creator-published", name: "Published", description: "You published a project.", signal: "projects", atLeast: 1 },
  { id: "creator-on-record", name: "On record", description: "You uploaded a creative work.", signal: "works", atLeast: 1 },
  { id: "creator-milestone", name: "Milestone maker", description: "A project milestone was completed.", signal: "milestones", atLeast: 1 },
  { id: "creator-collab", name: "Collaborator", description: "You joined another creator on a project.", signal: "collaborations", atLeast: 1 },
  { id: "creator-reviewed", name: "Reviewed", description: "You received a review.", signal: "reviewsReceived", atLeast: 1 },
];

const CREATOR_PERKS: PassPerk[] = [
  {
    id: "creator-promo",
    label: "Unlock creator promotion credits",
    description: "Promotion credit on the pass after 80 points from creator actions. Spending still uses your $RHOZE balance.",
    unlock: { kind: "points", points: 80 },
  },
  {
    id: "creator-brand-opps",
    label: "Access exclusive brand opportunities",
    description: "Brand opportunities open on this track at 180 creator points.",
    unlock: { kind: "points", points: 180 },
  },
  {
    id: "creator-analytics",
    label: "Unlock advanced creator analytics",
    description: "Advanced analytics open at 320 creator points. Figures stay limited to your own work.",
    unlock: { kind: "points", points: 320 },
  },
];

const BRAND_ACTIONS: PassAction[] = [
  {
    id: "complete-profile",
    label: "Complete profile",
    description: "Display name, bio, avatar, and at least one social or portfolio link.",
    points: 25,
    cap: 1,
    mode: "threshold",
    signal: "profileComplete",
    tracked: true,
    href: "/settings",
    cta: "Edit profile",
    rewardAction: "complete_profile",
  },
  refer(),
  {
    id: "publish-jobs",
    label: "Publish job opportunities",
    description: "Open calls you publish as project requests.",
    points: 20,
    cap: 3,
    mode: "per_unit",
    signal: "jobPosts",
    tracked: true,
    href: "/marketplace",
    cta: "Post a job",
    rewardAction: "publish_listing",
  },
  {
    id: "hire-creators",
    label: "Hire creators",
    description: "Inquiries you sent that became a project.",
    points: 30,
    cap: 3,
    mode: "per_unit",
    signal: "hires",
    tracked: true,
    href: "/explore/creators",
    cta: "Find creators",
  },
  {
    id: "launch-campaigns",
    label: "Launch creator campaigns",
    description: "Events you host once they are published.",
    points: 25,
    cap: 3,
    mode: "per_unit",
    signal: "campaigns",
    tracked: true,
    href: "/spaces/events/new",
    cta: "Create event",
  },
  {
    id: "sponsor-projects",
    label: "Sponsor creator projects",
    description: "A backing that has been verified. Amounts are not shown here.",
    points: 40,
    cap: 1,
    mode: "threshold",
    signal: "sponsorships",
    tracked: true,
    href: "/backer",
    cta: "Sponsor",
  },
  {
    id: "complete-collabs",
    label: "Complete brand collaborations",
    description: "Projects you own or joined that are marked completed.",
    points: 30,
    cap: 3,
    mode: "per_unit",
    signal: "completedCollabs",
    tracked: true,
    href: "/studio",
    cta: "View projects",
  },
  {
    id: "provide-resources",
    label: "Provide project resources or services",
    description: "Service listings on your account.",
    points: 15,
    cap: 3,
    mode: "per_unit",
    signal: "resources",
    tracked: true,
    href: "/services",
    cta: "List a service",
  },
  {
    id: "partnerships",
    label: "Build creator partnerships",
    description: "Creator projects that list you as a collaborator.",
    points: 20,
    cap: 3,
    mode: "per_unit",
    signal: "partnerships",
    tracked: true,
    href: "/messages?tab=projects",
    cta: "Partnerships",
  },
];

const BRAND_BADGES: PassBadge[] = [
  { id: "brand-ready", name: "Brand ready", description: "Your brand profile is complete.", signal: "profileComplete", atLeast: 1 },
  { id: "brand-hiring", name: "Hiring", description: "You published a job opportunity.", signal: "jobPosts", atLeast: 1 },
  { id: "brand-sponsor", name: "Sponsor", description: "You sponsored a creator project.", signal: "sponsorships", atLeast: 1 },
  { id: "brand-campaign", name: "Campaign lead", description: "You launched a published campaign.", signal: "campaigns", atLeast: 1 },
  { id: "brand-partner", name: "Partner", description: "You built a creator partnership.", signal: "partnerships", atLeast: 1 },
];

const BRAND_PERKS: PassPerk[] = [
  {
    id: "brand-analytics",
    label: "Unlock brand analytics",
    description: "Brand analytics open at 160 points. They cover your own jobs, campaigns, and partnerships.",
    unlock: { kind: "points", points: 160 },
  },
  {
    id: "brand-featured",
    label: "Access featured brand placement",
    description: "Opens at 320 points, or sooner if a featured placement is already on your account.",
    unlock: { kind: "points_or_signal", points: 320, signal: "featuredPlacement", atLeast: 1 },
  },
];

const INVESTOR_ACTIONS: PassAction[] = [
  {
    id: "investor-profile",
    label: "Complete investor profile",
    description: "Name, bio, and a headline or location, on an investor account.",
    points: 25,
    cap: 1,
    mode: "threshold",
    signal: "investorProfile",
    tracked: true,
    href: "/settings",
    cta: "Edit profile",
  },
  {
    id: "investor-verification",
    label: "Complete required verification",
    description: "Your own verification status. Documents, contact details, and wallet addresses stay off this pass.",
    points: 50,
    cap: 2,
    mode: "threshold",
    signal: "verification",
    tracked: true,
    href: "/settings/verification",
    cta: "Verification",
  },
  refer(),
  {
    id: "discover-projects",
    label: "Discover eligible projects",
    description: "Browse the backer desk. Visits are not stored, so this step does not move your points.",
    points: 0,
    cap: 1,
    mode: "threshold",
    tracked: false,
    href: "/backer",
    cta: "Discover",
  },
  {
    id: "save-opportunities",
    label: "Save investment opportunities",
    description: "Creators, works, and listings you save.",
    points: 5,
    cap: 5,
    mode: "per_unit",
    signal: "savedOpportunities",
    tracked: true,
    href: "/explore/creators",
    cta: "Save",
  },
  {
    id: "complete-investment",
    label: "Complete investment",
    description: "A verified project backing, or a coin position you funded. Amounts and deal names are not listed here.",
    points: 50,
    cap: 1,
    mode: "threshold",
    signal: "investments",
    tracked: true,
    href: "/backer",
    cta: "Review deals",
  },
  {
    id: "track-portfolio",
    label: "Track portfolio activity",
    description: "An open coin position on your account. Balances stay off this pass.",
    points: 15,
    cap: 1,
    mode: "threshold",
    signal: "portfolioPositions",
    tracked: true,
    href: "/portfolio",
    cta: "Portfolio",
  },
];

const INVESTOR_BADGES: PassBadge[] = [
  { id: "investor-filed", name: "Profile filed", description: "Your investor profile is complete.", signal: "investorProfile", atLeast: 1 },
  { id: "investor-verified", name: "Verified", description: "Required verification is complete.", signal: "verification", atLeast: 2 },
  { id: "investor-scout", name: "Scout", description: "You saved an opportunity.", signal: "savedOpportunities", atLeast: 1 },
  { id: "investor-allocated", name: "Allocated", description: "You completed an investment.", signal: "investments", atLeast: 1 },
  { id: "investor-watching", name: "Watching", description: "You are tracking a portfolio position.", signal: "portfolioPositions", atLeast: 1 },
];

const INVESTOR_PERKS: PassPerk[] = [
  {
    id: "investor-badges",
    label: "Unlock investor achievement badges",
    description: "The Verified badge stays on this pass after your own verification clears.",
    unlock: { kind: "badge", badgeId: "investor-verified" },
  },
  {
    id: "investor-reports",
    label: "Access eligible investor reports and insights",
    description: "Reports open at 120 points and only after verification. They cover your positions, not anyone else's.",
    unlock: {
      kind: "points_and",
      points: 120,
      requires: [{ signal: "verification", atLeast: 2 }],
    },
  },
];

export const PASS_TRACKS: readonly PassTrack[] = [
  {
    id: "supporter",
    label: "Fan / Supporter",
    eyebrow: "Support the work",
    summary: "Follow creators, show up on their releases, back projects, and earn supporter badges for verified support.",
    actions: FAN_ACTIONS,
    perks: FAN_PERKS,
    badges: FAN_BADGES,
  },
  {
    id: "creator",
    label: "Creator",
    eyebrow: "Ship the work",
    summary: "Finish your portfolio, publish and collaborate, then unlock promotion credits, brand opportunities, and analytics.",
    actions: CREATOR_ACTIONS,
    perks: CREATOR_PERKS,
    badges: CREATOR_BADGES,
  },
  {
    id: "brand",
    label: "Brand",
    eyebrow: "Work with creators",
    summary: "Post jobs, hire, campaign, and sponsor. Analytics and featured placement unlock as the work is recorded.",
    actions: BRAND_ACTIONS,
    perks: BRAND_PERKS,
    badges: BRAND_BADGES,
  },
  {
    id: "investor",
    label: "Investor",
    eyebrow: "Back eligible projects",
    summary: "File your profile, finish verification, and track only your own opportunities, investments, and reports.",
    actions: INVESTOR_ACTIONS,
    perks: INVESTOR_PERKS,
    badges: INVESTOR_BADGES,
  },
];

const BY_ID: Record<PassTrackId, PassTrack> = {
  supporter: PASS_TRACKS[0],
  creator: PASS_TRACKS[1],
  brand: PASS_TRACKS[2],
  investor: PASS_TRACKS[3],
};

export function getPassTrack(id: PassTrackId): PassTrack {
  return BY_ID[id];
}

/** Tracks shown on Creator's Pass. Investor stays in PASS_TRACKS and is not offered. */
export const PUBLIC_PASS_TRACKS = PASS_TRACKS.filter((track) => track.id !== "investor");

/** Highest-value tracked actions, for the short list on My Pass. */
export function highlightActions(trackId: PassTrackId | null | undefined, count = 3): PassAction[] {
  const track = trackId ? getPassTrack(trackId) : undefined;
  if (!track) return [];
  return [...track.actions]
    .filter((action) => action.tracked && action.points > 0)
    .sort((a, b) => b.points * b.cap - a.points * a.cap)
    .slice(0, count);
}
