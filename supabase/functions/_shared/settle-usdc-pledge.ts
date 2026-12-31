/**
 * USDC pledge settlement helpers.
 * verify-backer-settlement stays the public entry. These steps keep that file small.
 * A transfer must carry this pledge's memo, come from one sending wallet, and
 * match the cluster the browser and the server both named.
 */
import { convertQuote } from "./backer-math.ts";
import { jsonResponse } from "./cors.ts";
import { coinGeckoKey, serviceClient } from "./edge-auth.ts";
import { getSolRates } from "./coingecko.ts";
import { issuePassForPaidPledge } from "./issue-backer-pass.ts";
import { sendPaidPledgeReceipt } from "./pledge-receipt.ts";
import { configuredNetwork, loadUsdcTransfer, quoteUnitsFromUsd, usdcSettled } from "./verify-usdc-pledge.ts";
import { usdcUnitsToUsd } from "./usdc-pledge.ts";
import {
  claimedNetworkMatches,
  clusterForNetwork,
  clusterMatchesNetwork,
  memoBindsPledge,
} from "./usdc-pledge-bind.ts";

type Admin = ReturnType<typeof serviceClient>;
type ChainTx = Awaited<ReturnType<typeof loadUsdcTransfer>>;
type Rates = { solCad: number; quotedAt: string };

type PledgeRow = {
  id: string;
  backer_id: string;
  amount_cad: number;
  status: string;
  tx_signature: string | null;
  cluster: string | null;
};

type SettleJob = {
  admin: Admin;
  userId: string;
  pledgeId: string;
  signature: string;
  claimedNetwork: string;
  pledge?: PledgeRow;
  chain?: ChainTx;
  rates?: Rates;
  quoted?: number;
};

export async function settleUsdcPledge(
  userId: string,
  pledgeId: string,
  signature: string,
  claimedNetwork: string,
): Promise<Response> {
  const job: SettleJob = { admin: serviceClient(), userId, pledgeId, signature, claimedNetwork };
  const loaded = await loadOwnedPledge(job);
  if (loaded) return loaded;
  const already = await paidReplay(job);
  if (already) return already;
  return confirmAndPay(job);
}

async function loadOwnedPledge(job: SettleJob): Promise<Response | null> {
  const { data: pledge, error } = await job.admin
    .from("pledges")
    .select("id, pitch_id, backer_id, amount_cad, status, tx_signature, cad_sol_rate, cluster")
    .eq("id", job.pledgeId)
    .maybeSingle();
  if (error || !pledge) return jsonResponse({ error: "Pledge not found" }, 404);
  if (pledge.backer_id !== job.userId) return jsonResponse({ error: "This pledge belongs to another account" }, 403);
  job.pledge = pledge as PledgeRow;
  return clusterAgrees(job);
}

/** Browser cluster, stored pledge cluster, and SOLANA_ENV must name the same chain. */
function clusterAgrees(job: SettleJob): Response | null {
  const live = configuredNetwork();
  if (!claimedNetworkMatches({ claimed: job.claimedNetwork, network: live })) {
    return jsonResponse({ error: "This payment is on a different Solana network than the server." }, 409);
  }
  if (!clusterMatchesNetwork({ cluster: job.pledge!.cluster, network: live })) {
    return jsonResponse({ error: "This pledge was started on a different Solana network." }, 409);
  }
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
  const chainError = await rejectChainState(job);
  if (chainError) return chainError;
  return rejectBinding(job) ?? rejectAmount(job);
}

async function rejectChainState(job: SettleJob): Promise<Response | null> {
  const chain = job.chain!;
  if (!chain.clusterOk) {
    return jsonResponse({ error: "The Solana RPC is not on the configured cluster." }, 503);
  }
  if (chain.missing) {
    return jsonResponse({ error: "Transaction not found yet. Wait a moment and try again." }, 400);
  }
  if (!chain.failed) return null;
  await job.admin.from("pledges").update({ status: "cancelled", tx_signature: job.signature }).eq("id", job.pledgeId);
  return jsonResponse({ error: "Transaction failed on Solana" }, 400);
}

function senderMatchesPayer(chain: ChainTx): boolean {
  if (!chain.sender) return false;
  if (!chain.payer) return true;
  return chain.sender === chain.payer;
}

function rejectBinding(job: SettleJob): Response | null {
  const chain = job.chain!;
  if (!memoBindsPledge({ memos: chain.memos, pledgeId: job.pledgeId })) {
    return jsonResponse({ error: "This transaction is not marked for this pledge." }, 400);
  }
  if (senderMatchesPayer(chain)) return null;
  return jsonResponse({ error: "The USDC sender does not match the wallet that signed this payment." }, 400);
}

function rejectAmount(job: SettleJob): Response | null {
  if (usdcSettled(job.chain!.received, job.quoted!)) return null;
  return jsonResponse({
    error: `USDC transfer did not match the quote. Expected about ${usdcUnitsToUsd(job.quoted!)} USDC.`,
  }, 400);
}

async function markPaid(job: SettleJob): Promise<Response> {
  const chain = job.chain!;
  const updateError = await writePaidPledge(job, paidFields(job), job.rates!, chain);
  const blocked = paidWriteError(updateError);
  if (blocked) return blocked;
  const pass = await issuePassForPaidPledge(job.admin, job.pledgeId, payingWallet(chain));
  // A failed email must not undo a paid USDC pledge.
  await sendPaidPledgeReceipt(job.admin, job.pledgeId).catch(() => undefined);
  return paidReceipt(job, pass);
}

/** The paid row. Wallet and USDC amount are stored when the chain read has them. */
function paidFields(job: SettleJob): Record<string, unknown> {
  const chain = job.chain!;
  const rates = job.rates!;
  const paidUpdate: Record<string, unknown> = {
    status: "paid",
    tx_signature: job.signature,
    cluster: clusterForNetwork(chain.network),
    cad_sol_rate: rates.solCad,
    rate_at: rates.quotedAt,
  };
  const wallet = payingWallet(chain);
  if (wallet) paidUpdate.payer_wallet = wallet;
  if (Number.isFinite(chain.received)) paidUpdate.usdc_received = chain.received;
  return paidUpdate;
}

function payingWallet(chain: NonNullable<SettleJob["chain"]>) {
  return chain.sender ?? chain.payer ?? null;
}

function paidWriteError(updateError: { code?: string } | null) {
  if (updateError?.code === "23505") return jsonResponse({ error: "This transaction was already used" }, 409);
  if (updateError) throw updateError;
  return null;
}

async function writePaidPledge(job: SettleJob, paidUpdate: Record<string, unknown>, rates: NonNullable<SettleJob["rates"]>, chain: NonNullable<SettleJob["chain"]>) {
  let { error } = await job.admin.from("pledges").update(paidUpdate).eq("id", job.pledgeId);
  // Older databases may not have the wallet columns yet. The payment still settles.
  if (error && /payer_wallet|usdc_received/i.test(error.message)) {
    const retry = await job.admin.from("pledges").update({
      status: "paid",
      tx_signature: job.signature,
      cluster: clusterForNetwork(chain.network),
      cad_sol_rate: rates.solCad,
      rate_at: rates.quotedAt,
    }).eq("id", job.pledgeId);
    error = retry.error;
  }
  return error;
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
