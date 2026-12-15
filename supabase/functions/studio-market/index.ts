/**
 * Public read of the three house coins for the Studio walkthrough.
 * Only those mints. The key stays on the server. A miss is "not available".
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
  if (!ALLOWED.has(mint)) return jsonResponse({ available: false }, 200);

  const apiKey = coinGeckoKey();
  if (!apiKey) return jsonResponse({ available: false, mint }, 200);

  const admin = serviceClient();
  const cacheKey = `cg:studio:${mint}`;
  const cached = await readFreshCache(admin, cacheKey);
  if (cached) return jsonResponse({ ...cached, cached: true });

  const encoded = encodeURIComponent(mint);
  const tokenRes = await cgGet(`/onchain/networks/solana/tokens/${encoded}`, apiKey);
  const poolsRes = await cgGet(`/onchain/networks/solana/tokens/${encoded}/pools`, apiKey);
  const infoRes = await cgGet(`/onchain/networks/solana/tokens/${encoded}/info`, apiKey);
  const snapshot = parseTokenSnapshot(tokenRes.status === 200 ? tokenRes.body : null);
  const top = pickTopPool(poolsRes.status === 200 ? poolsRes.body : { data: [] });
  const poolAddress = top?.address ?? "";
  const hour = poolAddress
    ? await cgGet(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?aggregate=1&limit=168&currency=usd`, apiKey)
    : { status: 404, body: null };
  const holders = holderCount(infoRes.body);
  const payload = {
    available: snapshot.priceUsd != null,
    mint,
    priceUsd: snapshot.priceUsd,
    marketCapUsd: snapshot.marketCapUsd,
    fdvUsd: snapshot.fdvUsd,
    volume24hUsd: snapshot.volume24hUsd,
    liquidityUsd: snapshot.reserveUsd,
    holders,
    candles: parseOhlcv(hour.body).map((row) => ({ t: row.t, c: row.c })),
    source: "coingecko",
  };
  await writeCache(admin, cacheKey, payload, TTL_SECONDS);
  return jsonResponse(payload);
});

function holderCount(body: unknown): number | null {
  const attributes = (body as { data?: { attributes?: { holders?: { count?: unknown } } } })?.data?.attributes;
  const count = attributes?.holders?.count;
  const parsed = typeof count === "number" ? count : typeof count === "string" ? Number(count) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}
