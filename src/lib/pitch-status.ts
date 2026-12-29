/**
 * Deadline and progress rules for a pitch.
 * The database function close_due_pitches uses the same rules.
 * A public total counts only pledges Square has marked paid.
 */

import { AGREEMENT_V3, AGREEMENT_VERSION as CURRENT_AGREEMENT } from "@/lib/legal-copy";

export const AGREEMENT_VERSION = CURRENT_AGREEMENT;
export const SPONSORSHIP_AGREEMENT = "sponsorship v2";

/** Shown on the Investor tab. Not a pledge and not a payment. */
export const INVESTOR_INTEREST_COPY = "Investment terms for this project are being prepared with a lawyer. Register your interest and we'll share terms when they're ready. No money is taken here.";

export const AMOUNT_RANGES = [
  "Under 5000 CAD",
  "5000 to 25000 CAD",
  "25000 to 100000 CAD",
  "Over 100000 CAD",
] as const;

/** Previous card-only text. New pledges accept AGREEMENT_V3. */
export const AGREEMENT_V2 = `Your card is charged when you back this project.

If the project does not reach its goal by the deadline, you get a full refund to your card.

Funds are released to the creator milestone by milestone.

Rewards are as described on the pitch.

This is not equity and it is not a security.`;

/** Current backer agreement. New acceptances record this text. */
export { AGREEMENT_V3 };

export const AGREEMENT_V1 = `A pledge is a commitment, not a purchase.

Nothing is owed unless the goal is met.

If the goal is missed, or the project is abandoned, the pledge is marked for a refund. RhozeOS does not move money and does not run a payment processor.

This pledge is not equity and it is not a security.

Optional tokens are not investments.`;

export const PITCH_STATUSES = ["draft", "live", "funded", "missed", "cancelled"] as const;
export type PitchStatus = (typeof PITCH_STATUSES)[number];

export const PLEDGE_STATUSES = ["pledged", "cancelled", "refund_due", "fulfilled", "pending", "paid", "refunded"] as const;
export type PledgeStatus = (typeof PLEDGE_STATUSES)[number];

export type PledgeAmount = {
  amountCad: number;
  status: string;
};

export type PitchCloseInput = {
  status: PitchStatus;
  deadline: string;
  now: string;
  goalCad: number;
  pledges: PledgeAmount[];
};

export type PitchCloseResult = {
  status: PitchStatus;
  pledgeStatus: (current: string) => string;
};

/** Public bars count a pledge only after Square marks it paid. */
export function countsTowardGoal(status: string | null | undefined): boolean {
  return status === "paid";
}

export function pledgedTotal(pledges: PledgeAmount[]): number {
  return pledges.reduce((sum, pledge) => {
    if (!countsTowardGoal(pledge.status)) return sum;
    const amount = Number(pledge.amountCad);
    if (!Number.isFinite(amount) || amount <= 0) return sum;
    return sum + amount;
  }, 0);
}

export function backerCount(pledges: { status: string; backerId: string }[]): number {
  const ids = new Set<string>();
  for (const pledge of pledges) {
    if (countsTowardGoal(pledge.status) && pledge.backerId) ids.add(pledge.backerId);
  }
  return ids.size;
}

/** Share of the goal, capped at 100. A missing goal stays at 0. */
export function progressPercent(raised: number, goal: number): number {
  if (!Number.isFinite(goal) || goal <= 0) return 0;
  if (!Number.isFinite(raised) || raised <= 0) return 0;
  return Math.max(0, Math.min(100, (raised / goal) * 100));
}

export function pitchProgress(pledges: { amountCad: number; status: string; backerId: string }[], goalCad: number) {
  const total = pledgedTotal(pledges);
  return {
    totalPledged: total,
    backerCount: backerCount(pledges),
    percent: progressPercent(total, goalCad),
  };
}

/**
 * At the deadline a live pitch becomes funded or missed.
 * A miss does not move the card money. An admin refund does that in Square.
 */
export function closePitch(input: PitchCloseInput): PitchCloseResult {
  const unchanged = (current: string) => current;
  if (input.status !== "live") {
    return { status: input.status, pledgeStatus: unchanged };
  }
  const due = new Date(input.deadline).getTime();
  const now = new Date(input.now).getTime();
  if (!Number.isFinite(due) || !Number.isFinite(now) || due > now) {
    return { status: "live", pledgeStatus: unchanged };
  }
  const total = pledgedTotal(input.pledges);
  if (total >= input.goalCad) {
    return { status: "funded", pledgeStatus: unchanged };
  }
  return { status: "missed", pledgeStatus: unchanged };
}

export function daysLeft(deadline: string, now = new Date()): number {
  const end = new Date(deadline).getTime();
  if (!Number.isFinite(end)) return 0;
  return Math.ceil((end - now.getTime()) / 86_400_000);
}

export function daysLeftLabel(deadline: string, now = new Date()): string {
  const days = daysLeft(deadline, now);
  if (days < 0) return "Ended";
  if (days === 0) return "Ends today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}
