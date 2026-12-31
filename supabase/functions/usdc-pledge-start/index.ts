/**
 * Starts a USDC pledge. Square checkout is a separate function and is not called here.
 * The pledge stays pending until verify-backer-settlement sees the USDC land.
 */
import { convertQuote } from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { CoinGeckoError, getSolRates } from "../_shared/coingecko.ts";
import { coinGeckoKey, requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { configuredNetwork, pledgeTreasuryAddress } from "../_shared/verify-usdc-pledge.ts";
import { usdToUsdcUnits, usdcMintFor, usdcUnitsToUsd } from "../_shared/usdc-pledge.ts";
import { BACKING_CLOSED, pitchCanTakePayment } from "../_shared/seller-gate.ts";

const AGREEMENT = "v3";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  try {
    const apiKey = coinGeckoKey();
    if (!apiKey) {
      return jsonResponse({
        error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project.",
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const pitchId = String(body?.pitchId ?? "");
    const amountCad = Number(body?.amountCad);
    const tier = typeof body?.rewardTier === "string" ? body.rewardTier.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(pitchId)) return jsonResponse({ error: "Choose a pitch." }, 400);
    if (!Number.isFinite(amountCad) || amountCad <= 0) return jsonResponse({ error: "Enter an amount in CAD." }, 400);

    const db = serviceClient();
    const pitch = await loadPitch(db, pitchId);
    if (!pitch) return jsonResponse({ error: "This pitch could not be found." }, 404);
    if (pitch.status !== "live") return jsonResponse({ error: "This pitch is not open for backing." }, 400);
    // USDC stays available, but only when Rhozeland is the seller.
    if (!pitchCanTakePayment(pitch)) return jsonResponse({ error: BACKING_CLOSED }, 403);

    const { data: agreement, error: agreementError } = await db.from("agreement_versions").select("version, body_md, body_sha256").eq("version", AGREEMENT).maybeSingle();
    if (agreementError || !agreement) return jsonResponse({ error: "The fan agreement is not published yet." }, 400);

    const rates = await getSolRates(db, apiKey);
    const quote = convertQuote({ amount: amountCad, currency: "cad" }, { solCad: rates.solCad, solUsd: rates.solUsd });
    const units = usdToUsdcUnits(quote.amountUsd);
    if (!units) return jsonResponse({ error: "The live USDC quote is unavailable." }, 503);

    const network = configuredNetwork();
    const pledgeId = crypto.randomUUID();
    const { error: insertError } = await db.from("pledges").insert({
      id: pledgeId,
      pitch_id: pitch.id,
      backer_id: auth.userId,
      amount_cad: amountCad,
      reward_tier: tier || null,
      status: "pending",
      agreement_version: AGREEMENT,
      agreement_accepted_at: new Date().toISOString(),
      cad_sol_rate: rates.solCad,
      rate_at: rates.quotedAt,
      cluster: network === "mainnet" ? "mainnet-beta" : "devnet",
    });
    if (insertError) return jsonResponse({ error: "The pledge could not be saved." }, 500);

    const account = await db.auth.admin.getUserById(auth.userId);
    const signerEmail = account.data.user?.email?.trim().toLowerCase() ?? "";
    const { error: acceptError } = await db.from("agreement_acceptances").insert({
      pledge_id: pledgeId,
      user_id: auth.userId,
      agreement_version: AGREEMENT,
      body_sha256: agreement.body_sha256,
      signer_email: signerEmail || null,
    });
    if (acceptError) {
      await db.from("pledges").update({ status: "cancelled" }).eq("id", pledgeId);
      return jsonResponse({ error: "The agreement could not be saved." }, 500);
    }

    return jsonResponse({
      pledgeId,
      amount_cad: quote.amountCad,
      amount_usd: quote.amountUsd,
      amount_sol: quote.amountSol,
      amount_usdc: usdcUnitsToUsd(units),
      usdc_units: units,
      usdc_mint: usdcMintFor(network),
      treasury: pledgeTreasuryAddress(),
      network,
      cluster: network === "mainnet" ? "mainnet-beta" : "devnet",
      rates: { sol_cad: rates.solCad, sol_usd: rates.solUsd },
      quoted_at: rates.quotedAt,
      source: "coingecko",
    });
  } catch (err) {
    if (err instanceof CoinGeckoError) return jsonResponse({ error: err.message }, err.status);
    return jsonResponse({ error: err instanceof Error ? err.message : "USDC checkout did not start." }, 400);
  }
});

/** Loads the pitch, including the seller flag when that column exists. */
async function loadPitch(db: ReturnType<typeof serviceClient>, pitchId: string) {
  const withSeller = await db.from("pitches").select("id, slug, title, status, rhozeland_seller").eq("id", pitchId).maybeSingle();
  if (!withSeller.error) return withSeller.data;
  if (!/rhozeland_seller/i.test(withSeller.error.message)) return null;
  const fallback = await db.from("pitches").select("id, slug, title, status").eq("id", pitchId).maybeSingle();
  return fallback.data;
}
