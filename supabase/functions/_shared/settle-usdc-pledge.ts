/**
 * USDC pledge settlement helpers.
 * verify-backer-settlement stays the public entry. These steps keep that file small.
 */
import { convertQuote } from "./backer-math.ts";
import { jsonResponse } from "./cors.ts";
import { coinGeckoKey, serviceClient } from "./edge-auth.ts";
import { getSolRates } from "./coingecko.ts";
import { issuePassForPaidPledge } from "./issue-backer-pass.ts";
import { loadUsdcTransfer, quoteUnitsFromUsd, usdcSettled } from "./verify-usdc-pledge.ts";
import { usdcUnitsToUsd } from "./usdc-pledge.ts";

type Admin = ReturnType<typeof serviceClient>;
type PledgeRow = {
  id: string;
  backer_id: string;
  amount_cad: number;
  status: string;
  tx_signature: string | null;
};

export async function settleUsdcPledge(userId: string, pledgeId: string, signature: string): Promise<Response> {
  const admin = serviceClient();
  const pledge = await loadOwnedPledge(admin, userId, pledgeId);
  if (pledge instanceof Response) return pledge;
  const already = await paidReplay(admin, pledge, pledgeId, signature);
  if (already) return already;
  return confirmAndPay(admin, pledge, pledgeId, signature);
}

async function loadOwnedPledge(admin: Admin, userId: string, pledgeId: string): Promise<PledgeRow | Response> {
  const { data: pledge, error } = await admin
    .from("pledges")
    .select("id, pitch_id, backer_id, amount_cad, status, tx_signature, cad_sol_rate")
    .eq("id", pledgeId)
    .maybeSingle();
  if (error || !pledge) return jsonResponse({ error: "Pledge not found" }, 404);
  if (pledge.backer_id !== userId) return jsonResponse({ error: "This pledge belongs to another account" }, 403);
  return pledge as PledgeRow;
}

async function paidReplay(admin: Admin, pledge: PledgeRow, pledgeId: string, signature: string): Promise<Response | null> {
  if (pledge.status === "paid" && pledge.tx_signature === signature) {
    const pass = await issuePassForPaidPledge(admin, pledgeId, null);
    return jsonResponse({ success: true, status: "paid", already: true, pledge_id: pledgeId, signature, pass_id: pass.pass_id });
  }
  if (pledge.status === "paid") return jsonResponse({ error: "This pledge is already paid" }, 409);
  const { data: used } = await admin.from("pledges").select("id").eq("tx_signature", signature).neq("id", pledgeId).maybeSingle();
  if (used) return jsonResponse({ error: "This transaction was already used" }, 409);
  return null;
}

async function confirmAndPay(admin: Admin, pledge: PledgeRow, pledgeId: string, signature: string): Promise<Response> {
  const quoted = await quotedUnits(admin, Number(pledge.amount_cad));
  if (quoted instanceof Response) return quoted;
  const chain = await loadUsdcTransfer(signature);
  const chainError = await rejectBadTransfer(admin, pledgeId, signature, chain, quoted.units);
  if (chainError) return chainError;
  return markPaid(admin, pledge, pledgeId, signature, chain, quoted.rates);
}

async function quotedUnits(admin: Admin, amountCad: number) {
  const apiKey = coinGeckoKey();
  if (!apiKey) {
    return jsonResponse({ error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project." }, 503);
  }
  const rates = await getSolRates(admin, apiKey);
  const fresh = convertQuote({ amount: amountCad, currency: "cad" }, { solCad: rates.solCad, solUsd: rates.solUsd });
  const units = quoteUnitsFromUsd(fresh.amountUsd);
  if (!units) return jsonResponse({ error: "The live USDC quote is unavailable." }, 503);
  return { units, rates };
}

async function rejectBadTransfer(
  admin: Admin,
  pledgeId: string,
  signature: string,
  chain: Awaited<ReturnType<typeof loadUsdcTransfer>>,
  quoted: number,
): Promise<Response | null> {
  if (chain.missing) return jsonResponse({ error: "Transaction not found yet. Wait a moment and try again." }, 400);
  if (chain.failed) {
    await admin.from("pledges").update({ status: "cancelled", tx_signature: signature }).eq("id", pledgeId);
    return jsonResponse({ error: "Transaction failed on Solana" }, 400);
  }
  if (!usdcSettled(chain.received, quoted)) {
    return jsonResponse({ error: `USDC transfer did not match the quote. Expected about ${usdcUnitsToUsd(quoted)} USDC.` }, 400);
  }
  return null;
}

async function markPaid(
  admin: Admin,
  pledge: PledgeRow,
  pledgeId: string,
  signature: string,
  chain: Awaited<ReturnType<typeof loadUsdcTransfer>>,
  rates: { solCad: number; quotedAt: string },
): Promise<Response> {
  const { error: updateError } = await admin.from("pledges").update({
    status: "paid",
    tx_signature: signature,
    cluster: chain.network === "mainnet" ? "mainnet-beta" : "devnet",
    cad_sol_rate: rates.solCad,
    rate_at: rates.quotedAt,
  }).eq("id", pledgeId);
  if (updateError?.code === "23505") return jsonResponse({ error: "This transaction was already used" }, 409);
  if (updateError) throw updateError;
  const pass = await issuePassForPaidPledge(admin, pledgeId, chain.payer);
  return jsonResponse({
    success: true,
    status: "paid",
    pledge_id: pledgeId,
    signature,
    amount_cad: Number(pledge.amount_cad),
    amount_usdc: usdcUnitsToUsd(chain.received),
    network: chain.network,
    pass_id: pass.pass_id,
    on_chain_mint: pass.on_chain_mint,
  });
}
