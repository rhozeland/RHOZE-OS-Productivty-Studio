/**
 * coingecko-quote — CAD, USD, and SOL for a Rhozeland Backer amount.
 * CoinGecko Pro is called only here (and by the sibling functions), with the
 * COINGECKO_API_KEY secret. The browser never sees the key.
 *
 * Guests may read the cached SOL rates; signed-in callers may also pass a mint.
 * Optional mint adds a token USD price. A missing token does not fail the SOL quote.
 */
import { convertQuote } from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { getSolRates, getTokenUsd, CoinGeckoError } from "../_shared/coingecko.ts";
import { coinGeckoKey, requireUser, serviceClient } from "../_shared/edge-auth.ts";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Read-only price quotes are public. Guests get the cached SOL rates only;
    // a token lookup (one paid CoinGecko call per new mint) needs a signed-in user.
    const auth = await requireUser(req);
    const signedIn = !("response" in auth);

    const apiKey = coinGeckoKey();
    if (!apiKey) {
      return jsonResponse({
        error: "CoinGecko is not configured. Set the COINGECKO_API_KEY secret on this Supabase project.",
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
    const currency = String(body.currency ?? "");
    const mintRaw = typeof body.mint === "string" ? body.mint.trim() : "";
    const mint = signedIn && MINT_RE.test(mintRaw) ? mintRaw : "";

    const admin = serviceClient();
    const rates = await getSolRates(admin, apiKey);
    const quote = convertQuote({ amount, currency }, { solCad: rates.solCad, solUsd: rates.solUsd });

    let token: { mint: string; usd: number; sol: number; cached: boolean } | null = null;
    if (mint) {
      const tokenUsd = await getTokenUsd(admin, apiKey, mint);
      if (tokenUsd) {
        token = {
          mint,
          usd: tokenUsd.usd,
          sol: tokenUsd.usd / rates.solUsd,
          cached: tokenUsd.cached,
        };
      }
    }

    return jsonResponse({
      input_amount: quote.inputAmount,
      input_currency: quote.inputCurrency,
      amount_cad: quote.amountCad,
      amount_usd: quote.amountUsd,
      amount_sol: quote.amountSol,
      lamports: quote.lamports,
      rates: { sol_cad: rates.solCad, sol_usd: rates.solUsd },
      quoted_at: rates.quotedAt,
      cached: rates.cached,
      source: "coingecko",
      token,
    });
  } catch (err) {
    if (err instanceof CoinGeckoError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    const message = err instanceof Error ? err.message : "Could not build a quote";
    const status = /amount|currency|rates|small|large/i.test(message) ? 400 : 500;
    if (status === 500) console.error("coingecko-quote", message);
    return jsonResponse({ error: status === 400 ? message : "Could not build a quote" }, status);
  }
});

