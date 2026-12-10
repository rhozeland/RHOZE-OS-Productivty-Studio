/**
 * token-dashboard — read-only CoinGecko picture of a linked Solana mint.
 * Price, candles, volume, liquidity, FDV, and recent market trades.
 * It does not buy, sell, or mint anything. Devnet backings stay on the desk.
 */
import {
  DEFAULT_LIQUIDITY_THRESHOLDS,
  evaluateLiquidity,
  parseOhlcv,
  parsePoolList,
  parseTokenSnapshot,
  parseTrades,
  pickTopPool,
} from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { cgGet, CoinGeckoError, getSolRates, LIQUIDITY_CACHE_SECONDS } from "../_shared/coingecko.ts";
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
    if (!MINT_RE.test(mint)) {
      return jsonResponse({ error: "mint must be a Solana token address" }, 400);
    }

    const admin = serviceClient();
    const cacheKey = `cg:dash:${mint}`;
    const cached = await readFreshCache(admin, cacheKey);
    if (cached && cached.mint === mint) {
      return jsonResponse({ ...cached, cached: true, source: "coingecko" });
    }

    const encoded = encodeURIComponent(mint);
    const [rates, tokenRes, poolsRes] = await Promise.all([
      getSolRates(admin, apiKey),
      cgGet(`/onchain/networks/solana/tokens/${encoded}`, apiKey),
      cgGet(`/onchain/networks/solana/tokens/${encoded}/pools`, apiKey),
    ]);

    if (tokenRes.status !== 404 && (tokenRes.status < 200 || tokenRes.status >= 300)) {
      throw new CoinGeckoError(
        tokenRes.status === 429
          ? "CoinGecko rate limit reached. Wait a minute and try again."
          : `CoinGecko request failed (${tokenRes.status}).`,
        tokenRes.status === 429 ? 429 : 502,
      );
    }

    const snapshot = tokenRes.status === 404 ? parseTokenSnapshot(null) : parseTokenSnapshot(tokenRes.body);
    const pools = poolsRes.status >= 200 && poolsRes.status < 300 ? poolsRes.body : { data: [] };
    const top = pickTopPool(pools);
    const poolRows = parsePoolList(pools);
    const thresholds = {
      minReserveUsd: readThreshold("LIQUIDITY_MIN_RESERVE_USD", DEFAULT_LIQUIDITY_THRESHOLDS.minReserveUsd),
      minVolume24hUsd: readThreshold("LIQUIDITY_MIN_VOLUME_24H_USD", DEFAULT_LIQUIDITY_THRESHOLDS.minVolume24hUsd),
    };
    const liquidity = evaluateLiquidity(poolRows, thresholds);

    let ohlcv: ReturnType<typeof parseOhlcv> = [];
    let trades: ReturnType<typeof parseTrades> = [];
    if (top) {
      const pool = encodeURIComponent(top.address);
      const [candleRes, tradeRes] = await Promise.all([
        cgGet(`/onchain/networks/solana/pools/${pool}/ohlcv/hour?aggregate=1&limit=48&currency=usd`, apiKey),
        cgGet(`/onchain/networks/solana/pools/${pool}/trades`, apiKey),
      ]);
      if (candleRes.status >= 200 && candleRes.status < 300) ohlcv = parseOhlcv(candleRes.body);
      if (tradeRes.status >= 200 && tradeRes.status < 300) trades = parseTrades(tradeRes.body);
    }

    // Coin page fields are often empty. The deepest pool fills price, FDV, and liquidity.
    const priceUsd = snapshot.priceUsd ?? top?.priceUsd ?? null;
    const priceCad = priceUsd && rates.solUsd > 0
      ? Math.round(priceUsd * (rates.solCad / rates.solUsd) * 1e8) / 1e8
      : null;
    const volume = snapshot.volume24hUsd ?? (top && top.volume24hUsd > 0 ? top.volume24hUsd : null);
    const trading = (volume ?? 0) > 0 || trades.length > 0;

    const payload = {
      mint,
      name: snapshot.name,
      symbol: snapshot.symbol,
      image_url: snapshot.imageUrl,
      price_usd: priceUsd,
      price_cad: priceCad,
      // Null, not zero, so the desk can say "No trading yet".
      volume_24h_usd: trading ? volume : null,
      reserve_usd: snapshot.reserveUsd ?? top?.reserveUsd ?? null,
      fdv_usd: snapshot.fdvUsd ?? top?.fdvUsd ?? null,
      market_cap_usd: snapshot.marketCapUsd ?? top?.marketCapUsd ?? null,
      gt_score: snapshot.gtScore,
      trading,
      pool: top
        ? {
          address: top.address,
          name: top.name,
          reserve_usd: top.reserveUsd,
          volume_24h_usd: top.volume24hUsd,
          created_at: top.poolCreatedAt,
        }
        : null,
      ohlcv,
      trades,
      liquidity: {
        pass: liquidity.pass,
        reserve_usd: liquidity.reserveUsd,
        volume_24h_usd: liquidity.volume24hUsd,
        pool_count: liquidity.poolCount,
        reasons: liquidity.reasons,
        token_symbol: snapshot.symbol,
      },
      quoted_at: new Date().toISOString(),
    };

    await writeCache(admin, cacheKey, payload, LIQUIDITY_CACHE_SECONDS);
    return jsonResponse({ ...payload, cached: false, source: "coingecko" });
  } catch (err) {
    if (err instanceof CoinGeckoError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    console.error("token-dashboard", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not load the token dashboard" }, 500);
  }
});

