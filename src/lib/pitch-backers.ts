/**
 * Public backer copy. Counts and names come from paid pledge records only.
 * A missing name stays "Backer". Nothing here invents a supporter.
 */

export type PublicBacker = {
  display_name: string;
  avatar_url: string | null;
  reward_tier: string | null;
  backed_at: string;
};

/** Honest count for the goal bar. Zero is "No backers yet", never a fake seat. */
export function backerCountLabel(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (safe === 0) return "No backers yet";
  if (safe === 1) return "1 backer";
  return `${safe} backers`;
}

/** A public profile name, or "Backer" when the person has no public name. */
export function publicBackerName(name: string | null | undefined): string {
  const clean = (name ?? "").trim();
  return clean || "Backer";
}

/** Turn one RPC row into a public supporter. Empty names stay "Backer". */
export function publicBackerFrom(row: Record<string, unknown>): PublicBacker {
  return {
    display_name: publicBackerName(typeof row.display_name === "string" ? row.display_name : null),
    avatar_url: typeof row.avatar_url === "string" && row.avatar_url ? row.avatar_url : null,
    reward_tier: typeof row.reward_tier === "string" && row.reward_tier ? row.reward_tier : null,
    backed_at: typeof row.backed_at === "string" ? row.backed_at : "",
  };
}
