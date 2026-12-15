/**
 * Pledge totals read the existing backings table. A demo pledge tries to
 * land there as status "pledged" so it is not a verified settlement.
 * If the write is rejected, the browser keeps the amount locally.
 */
import { supabase } from "@/integrations/supabase/client";
import { cadToSol, type SolCadQuote } from "@/lib/coingecko";
import { noteSavedPledge, rememberLocalPledge } from "@/lib/pitch-intake";

const DEMO_REASON = "demo-pledge";

export function countsTowardGoal(status: string | null | undefined, reason: string | null | undefined): boolean {
  return status === "verified" || status === "pledged" || reason === DEMO_REASON;
}

export async function loadRaisedByProject(ids: string[]): Promise<Map<string, number>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const totals = new Map<string, number>();
  if (unique.length === 0) return totals;
  const { data, error } = await supabase
    .from("backings")
    .select("project_id, amount_cad, status, failure_reason")
    .in("project_id", unique);
  // A totals failure should not hide the Pitch Room.
  if (error || !data) return totals;
  for (const row of data) {
    if (!countsTowardGoal(row.status, row.failure_reason)) continue;
    const amount = Number(row.amount_cad);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    totals.set(row.project_id, (totals.get(row.project_id) ?? 0) + amount);
  }
  return totals;
}

export type PledgeReceipt = {
  mode: "saved" | "demo";
  amountCad: number;
  /** CAD per SOL. Null when the live rate was missing. Zero is never used as a stand-in. */
  solCad: number | null;
  amountSol: number | null;
  quotedAt: string | null;
};

function usableRate(rate: SolCadQuote | null | undefined): SolCadQuote | null {
  if (!rate || !(rate.solCad > 0) || !rate.quotedAt) return null;
  return rate;
}

export async function recordPledge(
  projectId: string,
  userId: string,
  amountCad: number,
  rate?: SolCadQuote | null,
): Promise<PledgeReceipt> {
  const quote = usableRate(rate);
  const amountSol = quote ? cadToSol(amountCad, quote.solCad) : null;
  const now = new Date().toISOString();
  // The table requires numbers. A missing rate is stored as 0 and is not shown.
  const { error } = await supabase.from("backings").insert({
    project_id: projectId,
    backer_id: userId,
    input_amount: amountCad,
    input_currency: "cad",
    amount_cad: amountCad,
    amount_usd: 0,
    amount_sol: amountSol ?? 0,
    lamports: amountSol != null ? Math.round(amountSol * 1_000_000_000) : 0,
    rate_sol_cad: quote?.solCad ?? 0,
    rate_sol_usd: 0,
    quoted_at: quote?.quotedAt ?? now,
    network: "devnet",
    status: "pledged",
    failure_reason: DEMO_REASON,
  });
  const receipt: PledgeReceipt = {
    mode: error ? "demo" : "saved",
    amountCad,
    solCad: quote?.solCad ?? null,
    amountSol,
    quotedAt: quote?.quotedAt ?? null,
  };
  if (error) {
    rememberLocalPledge(projectId, amountCad, quote);
    return receipt;
  }
  noteSavedPledge(projectId, amountCad);
  return receipt;
}
