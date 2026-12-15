/**
 * Release phases on a pitch, and how a verified amount splits across the team.
 */

export const RELEASE_PHASES = ["Pre-production", "Production", "Release", "Distribution"] as const;
export type ReleasePhase = (typeof RELEASE_PHASES)[number];

export const MILESTONE_STATUSES = ["planned", "in_progress", "delivered", "verified"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export type MilestoneLike = {
  id?: string;
  phase: string;
  title: string;
  status: string;
  amountCad?: number | null;
  percentOfGoal?: number | null;
  sortOrder?: number;
};

export type TeamShare = {
  name: string;
  role: string;
  splitPercent: number;
};

export function milestoneAmount(milestone: MilestoneLike, goalCad: number): number {
  if (milestone.amountCad != null && Number.isFinite(milestone.amountCad)) return milestone.amountCad;
  const percent = milestone.percentOfGoal;
  if (percent != null && Number.isFinite(percent) && goalCad > 0) {
    return Math.round(goalCad * percent) / 100;
  }
  return 0;
}

/** Delivered and verified phases fill the bar. Planned work stays empty. */
export function milestoneProgress(milestones: MilestoneLike[]) {
  const ordered = [...milestones].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const done = ordered.filter((item) => item.status === "delivered" || item.status === "verified").length;
  const verified = ordered.filter((item) => item.status === "verified").length;
  return {
    total: ordered.length,
    delivered: done,
    verified,
    percent: ordered.length === 0 ? 0 : (done / ordered.length) * 100,
  };
}

export function topReward(rewards: { name: string; minCad: number }[]): string | null {
  const named = rewards.filter((reward) => reward.name.trim());
  if (named.length === 0) return null;
  return [...named].sort((a, b) => a.minCad - b.minCad)[0].name;
}

export type PayoutLine = TeamShare & {
  cad: number;
  sol: number | null;
};

/** CAD and SOL for each teammate. A pitch with no team pays the creator. */
export function payoutSplit(amountCad: number, members: TeamShare[], solCad: number | null): PayoutLine[] {
  const rows = members.length > 0
    ? members
    : [{ name: "Creator", role: "Creator", splitPercent: 100 }];
  return rows.map((member) => {
    const cad = Math.round(amountCad * member.splitPercent) / 100;
    const sol = solCad != null && solCad > 0 ? cad / solCad : null;
    return { ...member, cad, sol };
  });
}
