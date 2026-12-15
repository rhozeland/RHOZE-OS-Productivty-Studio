/**
 * Public read of the three house coins. The CoinGecko key stays on the server.
 * Callers get price, FDV, volume, liquidity, holders, and candles. Cached for 60 seconds.
 */
import { parseOhlcv, parseTokenSnapshot, pickTopPool } from "../_shared/backer-math.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { cgGet } from "../_shared/coingecko.ts";
import { readFreshCache, writeCache } from "../_shared/price-cache.ts";
import { coinGeckoKey, serviceClient } from "../_shared/edge-auth.ts";

const ALLOWED = new Set([
  "BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump",
  "FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump",
  "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump",
]);

const TTL_SECONDS = 60;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  const mint = typeof body.mint === "string" ? body.mint.trim() : "";
  if (!ALLOWED.has(mint)) return jsonResponse({ error: "Unknown mint." }, 400);

  const apiKey = coinGeckoKey();
  if (!apiKey) return jsonResponse({ error: "CoinGecko is not configured." }, 503);

  const admin = serviceClient();
  const cacheKey = `cg:studio:${mint}`;
  const cached = await readFreshCache(admin, cacheKey);
  if (cached && typeof cached.priceUsd === "number") return jsonResponse({ ...cached, cached: true });

  const payload = await loadMint(mint, apiKey);
  if (payload.priceUsd == null) return jsonResponse({ error: "CoinGecko did not return a price." }, 502);
  await writeCache(admin, cacheKey, payload, TTL_SECONDS);
  return jsonResponse(payload);
});

async function cgRetry(path: string, apiKey: string): Promise<{ status: number; body: unknown }> {
  let wait = 500;
  let last = { status: 429, body: null as unknown };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    last = await cgGet(path, apiKey);
    if (last.status !== 429) return last;
    await new Promise((resolve) => setTimeout(resolve, wait));
    wait *= 2;
  }
  return last;
}

function holderCount(body: unknown): number | null {
  const attributes = (body as { data?: { attributes?: { holders?: { count?: unknown } } } })?.data?.attributes;
  const count = attributes?.holders?.count;
  const parsed = typeof count === "number" ? count : typeof count === "string" ? Number(count) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function firstNumber(values: Array<number | null | undefined>): number | null {
  for (const value of values) {
    if (value != null && Number.isFinite(value)) return value;
  }
  return null;
}

async function loadMint(mint: string, apiKey: string) {
  const encoded = encodeURIComponent(mint);
  const tokenRes = await cgRetry(`/onchain/networks/solana/tokens/${encoded}`, apiKey);
  const poolsRes = await cgRetry(`/onchain/networks/solana/tokens/${encoded}/pools`, apiKey);
  const infoRes = await cgRetry(`/onchain/networks/solana/tokens/${encoded}/info`, apiKey);
  const snapshot = parseTokenSnapshot(tokenRes.status === 200 ? tokenRes.body : null);
  const top = pickTopPool(poolsRes.status === 200 ? poolsRes.body : { data: [] }, mint);
  const poolAddress = top?.address ?? "";
  const hour = poolAddress
    ? await cgRetry(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=1&limit=168&currency=usd`, apiKey)
    : { status: 404, body: null };
  const priceUsd = firstNumber([snapshot.priceUsd, top?.priceUsd]);
  const fdvUsd = firstNumber([snapshot.fdvUsd, top?.fdvUsd]);
  const marketCapUsd = firstNumber([snapshot.marketCapUsd, top?.marketCapUsd]);
  return {
    mint,
    priceUsd,
    marketCapUsd,
    fdvUsd,
    capIsFdv: marketCapUsd == null && fdvUsd != null,
    volume24hUsd: firstNumber([snapshot.volume24hUsd, top?.volume24hUsd]) ?? 0,
    liquidityUsd: firstNumber([snapshot.reserveUsd, top?.reserveUsd]) ?? 0,
    holders: holderCount(infoRes.body),
    candles: parseOhlcv(hour.body).map((row) => ({ t: row.t, c: row.c })),
    source: "coingecko",
  };
}
