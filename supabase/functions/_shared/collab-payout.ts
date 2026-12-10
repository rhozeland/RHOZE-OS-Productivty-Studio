/**
 * Fee-then-split math for Rhozeland collab payouts.
 * The fee comes off the backing pool first. What remains is split.
 * The last collaborator absorbs rounding so the lines add up.
 */

export interface SplitInput {
  memberId: string;
  percent: number;
}

export interface PayoutShare {
  memberId: string;
  percent: number;
  lamports: number;
}

export interface PayoutPlan {
  poolLamports: number;
  feeBps: number;
  feeLamports: number;
  distributableLamports: number;
  shares: PayoutShare[];
}

export function assertSplitsSumTo100(splits: SplitInput[]): void {
  if (!splits.length) throw new Error("Add at least one collaborator split");
  const total = splits.reduce((sum, row) => sum + row.percent, 0);
  const rounded = Math.round(total * 100) / 100;
  if (rounded !== 100) throw new Error("Collaborator splits must sum to 100");
  for (const row of splits) {
    if (!(row.percent > 0)) throw new Error("Each split percent must be greater than zero");
  }
}

/** Apply the platform fee, then each collaborator's percent of what is left. */
export function planPayout(poolLamports: number, feeBps: number, splits: SplitInput[]): PayoutPlan {
  if (!Number.isInteger(poolLamports) || poolLamports <= 0) {
    throw new Error("The backing pool must be a positive number of lamports");
  }
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
    throw new Error("Platform fee must be between 0 and 10000 basis points");
  }
  assertSplitsSumTo100(splits);

  const feeLamports = Math.floor((poolLamports * feeBps) / 10_000);
  const distributableLamports = poolLamports - feeLamports;
  const shares = splits.map((row) => ({
    memberId: row.memberId,
    percent: row.percent,
    lamports: Math.floor((distributableLamports * row.percent) / 100),
  }));
  const assigned = shares.reduce((sum, row) => sum + row.lamports, 0);
  shares[shares.length - 1].lamports += distributableLamports - assigned;

  return { poolLamports, feeBps, feeLamports, distributableLamports, shares };
}

/** Unsigned DevNet transfer description. Nothing here is signed or broadcast. */
export function transferInstruction(from: string, to: string, lamports: number) {
  return {
    network: "devnet" as const,
    program: "system",
    from,
    to,
    lamports,
  };
}

