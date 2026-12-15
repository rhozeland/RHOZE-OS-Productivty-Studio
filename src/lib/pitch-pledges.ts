/**
 * Pledge writes land in the pledges table.
 * A refused write is an error. The browser does not keep a private copy.
 */
import { supabase } from "@/integrations/supabase/client";
import type { SolCadQuote } from "@/lib/coingecko";
import { recordPledge as savePledge, type PledgeReceipt } from "@/lib/pitch-db";

export type { PledgeReceipt };

export function countsTowardGoal(status: string | null | undefined): boolean {
  return status === "pledged" || status === "fulfilled" || status === "verified";
}

/** Legacy project cards still read the backings table. A failed read stays at zero. */
export async function loadRaisedByProject(ids: string[]): Promise<Map<string, number>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const totals = new Map<string, number>();
  if (unique.length === 0) return totals;
  const { data, error } = await supabase
    .from("backings")
    .select("project_id, amount_cad, status")
    .in("project_id", unique);
  if (error || !data) return totals;
  for (const row of data) {
    if (!countsTowardGoal(row.status)) continue;
    const amount = Number(row.amount_cad);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    totals.set(row.project_id, (totals.get(row.project_id) ?? 0) + amount);
  }
  return totals;
}

export async function recordPledge(
  pitchId: string,
  userId: string,
  amountCad: number,
  rate?: SolCadQuote | null,
  options?: { agreementVersion?: string; rewardTier?: string | null },
): Promise<PledgeReceipt> {
  return savePledge({
    pitchId,
    userId,
    amountCad,
    rewardTier: options?.rewardTier ?? null,
    agreementVersion: options?.agreementVersion ?? "v1",
    rate,
  });
}
