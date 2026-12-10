/**
 * liquidity-check — pass or fail for a Solana mint using CoinGecko on-chain data.
 * Looks at the deepest pool's reserve and 24h volume. This is a warning badge,
 * not a promise that a token is safe, and it does not block a Devnet settlement.
 */
import {
  DEFAULT_LIQUIDITY_THRESHOLDS,
  evaluateLiquidity,
  NO_TOKEN_LINKED,
  parsePoolList,
} from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { cgGet, CoinGeckoError, LIQUIDITY_CACHE_SECONDS } from "../_shared/coingecko.ts";
import { readFreshCache, writeCache } from "../_shared/price-cache.ts";
import { coinGeckoKey, requireUser, serviceClient } from "../_shared/edge-auth.ts";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function readThreshold(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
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
    const mint = typeof body.mint === "string" ? body.mint.trim() : "";
    // No mint is a normal project, not a failed check. Answer before CoinGecko.
    if (!mint) {
      return jsonResponse(NO_TOKEN_LINKED);
    }
    if (!MINT_RE.test(mint)) {
      return jsonResponse({ error: "mint must be a Solana token address" }, 400);
    }

    const thresholds = {
      minReserveUsd: readThreshold("LIQUIDITY_MIN_RESERVE_USD", DEFAULT_LIQUIDITY_THRESHOLDS.minReserveUsd),
      minVolume24hUsd: readThreshold("LIQUIDITY_MIN_VOLUME_24H_USD", DEFAULT_LIQUIDITY_THRESHOLDS.minVolume24hUsd),
    };

    const admin = serviceClient();
    const cacheKey = `cg:liq:${mint}:${thresholds.minReserveUsd}:${thresholds.minVolume24hUsd}`;
    const cached = await readFreshCache(admin, cacheKey);
    if (cached && typeof cached.pass === "boolean") {
      return jsonResponse({ ...cached, cached: true, source: "coingecko" });
    }

    const [poolsRes, tokenRes] = await Promise.all([
      cgGet(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`, apiKey),
      cgGet(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}`, apiKey),
    ]);

    if (poolsRes.status !== 404 && (poolsRes.status < 200 || poolsRes.status >= 300)) {
      throw new CoinGeckoError(
        poolsRes.status === 429
          ? "CoinGecko rate limit reached. Wait a minute and try again."
          : poolsRes.status === 401 || poolsRes.status === 403
            ? "CoinGecko rejected the API key. Check the COINGECKO_API_KEY secret."
            : `CoinGecko request failed (${poolsRes.status}).`,
        poolsRes.status === 429 ? 429 : 502,
      );
    }

    const pools = poolsRes.status === 404 ? [] : parsePoolList(poolsRes.body);
    const result = evaluateLiquidity(pools, thresholds);
    const symbol = tokenRes.status >= 200 && tokenRes.status < 300
      ? (tokenRes.body?.data?.attributes?.symbol as string | undefined) ?? null
      : null;

    const payload = {
      mint,
      pass: result.pass,
      reserve_usd: result.reserveUsd,
      volume_24h_usd: result.volume24hUsd,
      pool_count: result.poolCount,
      reasons: result.reasons,
      thresholds: {
        min_reserve_usd: thresholds.minReserveUsd,
        min_volume_24h_usd: thresholds.minVolume24hUsd,
      },
      token_symbol: symbol,
      quoted_at: new Date().toISOString(),
    };

    await writeCache(admin, cacheKey, payload, LIQUIDITY_CACHE_SECONDS);

    return jsonResponse({ ...payload, cached: false, source: "coingecko" });
  } catch (err) {
    if (err instanceof CoinGeckoError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error("liquidity-check", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not check liquidity" }, 500);
  }
});

