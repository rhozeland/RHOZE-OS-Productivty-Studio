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
type ChainTx = Awaited<ReturnType<typeof loadUsdcTransfer>>;
type Rates = { solCad: number; quotedAt: string };

type PledgeRow = {
  id: string;
  backer_id: string;
  amount_cad: number;
  status: string;
  tx_signature: string | null;
};

type SettleJob = {
  admin: Admin;
  userId: string;
  pledgeId: string;
  signature: string;
  pledge?: PledgeRow;
  chain?: ChainTx;
  rates?: Rates;
  quoted?: number;
};

export async function settleUsdcPledge(userId: string, pledgeId: string, signature: string): Promise<Response> {
  const job: SettleJob = { admin: serviceClient(), userId, pledgeId, signature };
  const loaded = await loadOwnedPledge(job);
  if (loaded) return loaded;
  const already = await paidReplay(job);
  if (already) return already;
  return confirmAndPay(job);
}

async function loadOwnedPledge(job: SettleJob): Promise<Response | null> {
  const { data: pledge, error } = await job.admin
    .from("pledges")
    .select("id, pitch_id, backer_id, amount_cad, status, tx_signature, cad_sol_rate")
    .eq("id", job.pledgeId)
    .maybeSingle();
  if (error || !pledge) return jsonResponse({ error: "Pledge not found" }, 404);
  if (pledge.backer_id !== job.userId) return jsonResponse({ error: "This pledge belongs to another account" }, 403);
  job.pledge = pledge as PledgeRow;
  return null;
}

async function paidReplay(job: SettleJob): Promise<Response | null> {
  const pledge = job.pledge!;
  if (pledge.status === "paid" && pledge.tx_signature === job.signature) {
    const pass = await issuePassForPaidPledge(job.admin, job.pledgeId, null);
    return jsonResponse({ success: true, status: "paid", already: true, pledge_id: job.pledgeId, signature: job.signature, pass_id: pass.pass_id });
  }
  if (pledge.status === "paid") return jsonResponse({ error: "This pledge is already paid" }, 409);
  const { data: used } = await job.admin.from("pledges").select("id").eq("tx_signature", job.signature).neq("id", job.pledgeId).maybeSingle();
  if (used) return jsonResponse({ error: "This transaction was already used" }, 409);
  return null;
}

async function confirmAndPay(job: SettleJob): Promise<Response> {
  const quoteError = await fillQuote(job);
  if (quoteError) return quoteError;
  job.chain = await loadUsdcTransfer(job.signature);
  const chainError = await rejectBadTransfer(job);
  if (chainError) return chainError;
  return markPaid(job);
}

async function fillQuote(job: SettleJob): Promise<Response | null> {
  const apiKey = coinGeckoKey();
  if (!apiKey) {
    return jsonResponse({ error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project." }, 503);
  }
  const rates = await getSolRates(job.admin, apiKey);
  const fresh = convertQuote(
    { amount: Number(job.pledge!.amount_cad), currency: "cad" },
    { solCad: rates.solCad, solUsd: rates.solUsd },
  );
  const units = quoteUnitsFromUsd(fresh.amountUsd);
  if (!units) return jsonResponse({ error: "The live USDC quote is unavailable." }, 503);
  job.quoted = units;
  job.rates = { solCad: rates.solCad, quotedAt: rates.quotedAt };
  return null;
}

async function rejectBadTransfer(job: SettleJob): Promise<Response | null> {
  const chain = job.chain!;
  if (chain.missing) return jsonResponse({ error: "Transaction not found yet. Wait a moment and try again." }, 400);
  if (chain.failed) {
    await job.admin.from("pledges").update({ status: "cancelled", tx_signature: job.signature }).eq("id", job.pledgeId);
    return jsonResponse({ error: "Transaction failed on Solana" }, 400);
  }
  if (!usdcSettled(chain.received, job.quoted!)) {
    return jsonResponse({ error: `USDC transfer did not match the quote. Expected about ${usdcUnitsToUsd(job.quoted!)} USDC.` }, 400);
  }
  return null;
}

async function markPaid(job: SettleJob): Promise<Response> {
  const chain = job.chain!;
  const rates = job.rates!;
  const { error: updateError } = await job.admin.from("pledges").update({
    status: "paid",
    tx_signature: job.signature,
    cluster: chain.network === "mainnet" ? "mainnet-beta" : "devnet",
    cad_sol_rate: rates.solCad,
    rate_at: rates.quotedAt,
  }).eq("id", job.pledgeId);
  if (updateError?.code === "23505") return jsonResponse({ error: "This transaction was already used" }, 409);
  if (updateError) throw updateError;
  const pass = await issuePassForPaidPledge(job.admin, job.pledgeId, chain.payer);
  return paidReceipt(job, pass);
}

function paidReceipt(job: SettleJob, pass: { pass_id: string | null; on_chain_mint: string | null }): Response {
  const chain = job.chain!;
  return jsonResponse({
    success: true,
    status: "paid",
    pledge_id: job.pledgeId,
    signature: job.signature,
    amount_cad: Number(job.pledge!.amount_cad),
    amount_usdc: usdcUnitsToUsd(chain.received),
    network: chain.network,
    pass_id: pass.pass_id,
    on_chain_mint: pass.on_chain_mint,
  });
}
