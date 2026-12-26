/**
 * verify-backer-settlement — Devnet twin of verify-sol-payment.
 *
 * It repeats that function's checks (the signature exists, the transfer did
 * not fail, the treasury received the SOL, the amount is within 1%).
 * It does not call verify-sol-payment. That function watches mainnet and
 * adds RhozeOS credits against one platform treasury. This desk is Devnet
 * only, pays the project's own treasury, and never mints credits.
 */
import { Connection, clusterApiUrl } from "https://esm.sh/@solana/web3.js@1.98.4";
import {
  convertQuote,
  paymentWithinQuote,
  quoteDriftOk,
  quoteIsFresh,
} from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { CoinGeckoError, getSolRates } from "../_shared/coingecko.ts";
import { coinGeckoKey, requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { issueBackerPass, issuePassForPaidPledge } from "../_shared/issue-backer-pass.ts";
import { loadUsdcTransfer, quoteUnitsFromUsd, usdcSettled } from "../_shared/verify-usdc-pledge.ts";
import { usdcUnitsToUsd } from "../_shared/usdc-pledge.ts";

const SIGNATURE_RE = /^[1-9A-HJ-NP-Za-km-z]{64,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function explorerUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

function accountKeyBase58(key: unknown): string {
  if (!key) return "";
  if (typeof key === "string") return key;
  if (typeof (key as { toBase58?: () => string }).toBase58 === "function") {
    return (key as { toBase58: () => string }).toBase58();
  }
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const auth = await requireUser(req);
    if ("response" in auth) return auth.response;

    const apiKey = coinGeckoKey();
    if (!apiKey) {
      return jsonResponse({
        error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project.",
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const backingId = String(body.backing_id ?? "");
    const pledgeId = String(body.pledge_id ?? "");
    const signature = String(body.signature ?? "").trim();
    if (!SIGNATURE_RE.test(signature)) {
      return jsonResponse({ error: "signature is not a Solana transaction signature" }, 400);
    }
    // USDC pitch pledges settle here. The DevNet SOL backing path below stays unchanged.
    if (UUID_RE.test(pledgeId)) {
      return await settleUsdcPledge(auth.userId, pledgeId, signature);
    }
    if (!UUID_RE.test(backingId)) {
      return jsonResponse({ error: "backing_id is required" }, 400);
    }

    const admin = serviceClient();
    const { data: backing, error: loadError } = await admin
      .from("backings")
      .select("*")
      .eq("id", backingId)
      .maybeSingle();
    if (loadError || !backing) {
      return jsonResponse({ error: "Backing not found" }, 404);
    }
    if (backing.backer_id !== auth.userId) {
      return jsonResponse({ error: "This backing belongs to another account" }, 403);
    }
    if (backing.network !== "devnet") {
      return jsonResponse({ error: "Rhozeland Backer only settles on Devnet" }, 400);
    }
    if (backing.status === "verified" && backing.tx_signature === signature) {
      return jsonResponse({
        success: true,
        status: "verified",
        already: true,
        network: "devnet",
        signature,
        explorer_url: explorerUrl(signature),
        amount_sol: Number(backing.amount_sol),
        amount_cad: Number(backing.amount_cad),
        amount_usd: Number(backing.amount_usd),
      });
    }
    if (backing.status === "verified") {
      return jsonResponse({ error: "This backing is already verified" }, 409);
    }
    if (backing.status === "failed") {
      return jsonResponse({ error: "This backing failed. Start a new quote." }, 409);
    }
    if (!quoteIsFresh(backing.quoted_at, Date.now())) {
      return jsonResponse({ error: "This quote expired. Ask CoinGecko for a new one." }, 409);
    }

    const { data: used } = await admin
      .from("backings")
      .select("id")
      .eq("tx_signature", signature)
      .neq("id", backingId)
      .maybeSingle();
    if (used) {
      return jsonResponse({ error: "This transaction was already used" }, 409);
    }

    const { data: project } = await admin
      .from("projects")
      .select("id, devnet_treasury")
      .eq("id", backing.project_id)
      .maybeSingle();
    // Project treasury wins. Otherwise use the $RHOZE DevNet deployer.
    const treasury = (project?.devnet_treasury as string | null)
      || Deno.env.get("BACKER_DEVNET_TREASURY")?.trim()
      || "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";

    const rates = await getSolRates(admin, apiKey);
    const fresh = convertQuote(
      { amount: Number(backing.input_amount), currency: backing.input_currency },
      { solCad: rates.solCad, solUsd: rates.solUsd },
    );
    if (!quoteDriftOk(Number(backing.lamports), fresh.lamports)) {
      return jsonResponse({
        error: "The SOL price moved more than 5% since this quote. Request a new quote.",
      }, 409);
    }

    // Devnet only. clusterApiUrl("devnet") cannot be pointed at mainnet from here.
    const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
    const tx = await connection.getTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    if (!tx) {
      return jsonResponse({
        error: "Transaction not found on Devnet yet. Wait a moment and try again.",
      }, 400);
    }
    if (tx.meta?.err) {
      await admin.from("backings").update({
        status: "failed",
        failure_reason: "Transaction failed on Devnet",
        tx_signature: signature,
      }).eq("id", backingId);
      return jsonResponse({ error: "Transaction failed on Devnet" }, 400);
    }

    const keys = tx.transaction.message.staticAccountKeys ?? [];
    let treasuryIndex = -1;
    for (let i = 0; i < keys.length; i++) {
      if (accountKeyBase58(keys[i]) === treasury) {
        treasuryIndex = i;
        break;
      }
    }
    if (treasuryIndex === -1) {
      await admin.from("backings").update({
        status: "failed",
        failure_reason: "Payment did not reach the project DevNet treasury",
        tx_signature: signature,
      }).eq("id", backingId);
      return jsonResponse({ error: "Payment did not reach the project DevNet treasury" }, 400);
    }

    const received = (tx.meta?.postBalances?.[treasuryIndex] ?? 0) - (tx.meta?.preBalances?.[treasuryIndex] ?? 0);
    if (!paymentWithinQuote(received, fresh.lamports)) {
      await admin.from("backings").update({
        status: "failed",
        failure_reason: "On-chain amount did not match the CoinGecko quote",
        tx_signature: signature,
      }).eq("id", backingId);
      return jsonResponse({
        error: `Devnet transfer did not match the quote. Expected about ${fresh.amountSol} SOL.`,
      }, 400);
    }

    // The verified row records what actually landed, priced by CoinGecko.
    const settled = convertQuote(
      { amount: received / 1_000_000_000, currency: "sol" },
      { solCad: rates.solCad, solUsd: rates.solUsd },
    );
    const { error: updateError } = await admin.from("backings").update({
      status: "verified",
      tx_signature: signature,
      amount_sol: settled.amountSol,
      amount_cad: settled.amountCad,
      amount_usd: settled.amountUsd,
      lamports: received,
      rate_sol_cad: rates.solCad,
      rate_sol_usd: rates.solUsd,
      verified_at: new Date().toISOString(),
      failure_reason: null,
    }).eq("id", backingId);

    if (updateError) {
      if (updateError.code === "23505") {
        return jsonResponse({ error: "This transaction was already used" }, 409);
      }
      throw updateError;
    }

    const wallet = accountKeyBase58(tx.transaction.message.staticAccountKeys?.[0]);
    const pass = await issueBackerPass(admin, {
      id: backingId,
      project_id: backing.project_id,
      backer_id: backing.backer_id,
      amount_sol: settled.amountSol,
    }, wallet || null);

    return jsonResponse({
      success: true,
      status: "verified",
      network: "devnet",
      signature,
      explorer_url: explorerUrl(signature),
      amount_sol: settled.amountSol,
      amount_cad: settled.amountCad,
      amount_usd: settled.amountUsd,
      pass_id: pass.pass_id,
      pass_skipped: pass.skipped,
    });
  } catch (err) {
    if (err instanceof CoinGeckoError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error("verify-backer-settlement", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not verify the Devnet payment" }, 500);
  }
});

/** Mark a USDC pledge paid after the treasury actually received the tokens. */
async function settleUsdcPledge(userId: string, pledgeId: string, signature: string): Promise<Response> {
  const admin = serviceClient();
  const { data: pledge, error: loadError } = await admin
    .from("pledges")
    .select("id, pitch_id, backer_id, amount_cad, status, tx_signature, cad_sol_rate")
    .eq("id", pledgeId)
    .maybeSingle();
  if (loadError || !pledge) return jsonResponse({ error: "Pledge not found" }, 404);
  if (pledge.backer_id !== userId) return jsonResponse({ error: "This pledge belongs to another account" }, 403);
  if (pledge.status === "paid" && pledge.tx_signature === signature) {
    const pass = await issuePassForPaidPledge(admin, pledgeId, null);
    return jsonResponse({ success: true, status: "paid", already: true, pledge_id: pledgeId, signature, pass_id: pass.pass_id });
  }
  if (pledge.status === "paid") return jsonResponse({ error: "This pledge is already paid" }, 409);

  const { data: used } = await admin.from("pledges").select("id").eq("tx_signature", signature).neq("id", pledgeId).maybeSingle();
  if (used) return jsonResponse({ error: "This transaction was already used" }, 409);

  const apiKey = coinGeckoKey();
  if (!apiKey) {
    return jsonResponse({ error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project." }, 503);
  }
  const rates = await getSolRates(admin, apiKey);
  const fresh = convertQuote({ amount: Number(pledge.amount_cad), currency: "cad" }, { solCad: rates.solCad, solUsd: rates.solUsd });
  const quoted = quoteUnitsFromUsd(fresh.amountUsd);
  if (!quoted) return jsonResponse({ error: "The live USDC quote is unavailable." }, 503);

  const chain = await loadUsdcTransfer(signature);
  if (chain.missing) {
    return jsonResponse({ error: "Transaction not found yet. Wait a moment and try again." }, 400);
  }
  if (chain.failed) {
    await admin.from("pledges").update({ status: "cancelled", tx_signature: signature }).eq("id", pledgeId);
    return jsonResponse({ error: "Transaction failed on Solana" }, 400);
  }
  if (!usdcSettled(chain.received, quoted)) {
    return jsonResponse({
      error: `USDC transfer did not match the quote. Expected about ${usdcUnitsToUsd(quoted)} USDC.`,
    }, 400);
  }

  const { error: updateError } = await admin.from("pledges").update({
    status: "paid",
    tx_signature: signature,
    cluster: chain.network === "mainnet" ? "mainnet-beta" : "devnet",
    cad_sol_rate: rates.solCad,
    rate_at: rates.quotedAt,
  }).eq("id", pledgeId);
  if (updateError) {
    if (updateError.code === "23505") return jsonResponse({ error: "This transaction was already used" }, 409);
    throw updateError;
  }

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

