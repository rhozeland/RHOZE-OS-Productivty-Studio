/**
 * Server-side CoinGecko Pro calls for Rhozeland Backer.
 * The API key is passed in by the edge function. It is never written to a response.
 */
import { pickTopPool } from "./backer-math.ts";
import { readFreshCache, writeCache } from "./price-cache.ts";

const BASE = "https://pro-api.coingecko.com/api/v3";

/** Shared by every backer so one SOL price serves the whole desk. */
export const SOL_PRICE_CACHE_KEY = "cg:simple:solana:cad,usd";

/** Inside the 30–60s window from the brief. */
export const QUOTE_CACHE_SECONDS = 45;
export const LIQUIDITY_CACHE_SECONDS = 60;

type CacheClient = {
  from: (table: string) => any;
};

export class CoinGeckoError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
  }
}

export async function cgGet(path: string, apiKey: string): Promise<{ status: number; body: any }> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      accept: "application/json",
      // Pro Analyst plan. Header stays on the server.
      "x-cg-pro-api-key": apiKey,
    },
    signal: AbortSignal.timeout(12_000),
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

function failStatus(status: number): CoinGeckoError {
  if (status === 429) {
    return new CoinGeckoError("CoinGecko rate limit reached. Wait a minute and try again.", 429);
  }
  if (status === 401 || status === 403) {
    return new CoinGeckoError("CoinGecko rejected the API key. Check the COINGECKO_API_KEY secret.", 502);
  }
  return new CoinGeckoError(`CoinGecko request failed (${status}).`, 502);
}

export async function getSolRates(
  admin: CacheClient,
  apiKey: string,
): Promise<{ solCad: number; solUsd: number; quotedAt: string; cached: boolean }> {
  const cached = await readFreshCache(admin, SOL_PRICE_CACHE_KEY);
  if (
    cached &&
    Number(cached.sol_cad) > 0 &&
    Number(cached.sol_usd) > 0 &&
    typeof cached.quoted_at === "string"
  ) {
    return {
      solCad: Number(cached.sol_cad),
      solUsd: Number(cached.sol_usd),
      quotedAt: cached.quoted_at,
      cached: true,
    };
  }

  const { status, body } = await cgGet(
    "/simple/price?ids=solana&vs_currencies=cad,usd&include_last_updated_at=true",
    apiKey,
  );
  if (status < 200 || status >= 300) throw failStatus(status);

  const row = body?.solana;
  const solCad = Number(row?.cad);
  const solUsd = Number(row?.usd);
  if (!(solCad > 0) || !(solUsd > 0)) {
    throw new CoinGeckoError("CoinGecko did not return CAD and USD prices for SOL.", 502);
  }

  // quoted_at is when RhozeOS fetched the price, not the exchange print.
  // A 15-minute settlement window is measured from this stamp.
  // CoinGecko's last_updated_at can lag and would expire a quote the backer just saw.
  const quotedAt = new Date().toISOString();
  const updated = Number(row?.last_updated_at);
  const priceUpdatedAt = Number.isFinite(updated) && updated > 0
    ? new Date(updated * 1000).toISOString()
    : quotedAt;

  await writeCache(admin, SOL_PRICE_CACHE_KEY, {
    sol_cad: solCad,
    sol_usd: solUsd,
    quoted_at: quotedAt,
    price_updated_at: priceUpdatedAt,
  }, QUOTE_CACHE_SECONDS);

  return { solCad, solUsd, quotedAt, cached: false };
}

/**
 * USD price for a Solana mint. Returns null when CoinGecko has no row,
 * so a missing token never blocks the SOL quote.
 */
export async function getTokenUsd(
  admin: CacheClient,
  apiKey: string,
  mint: string,
): Promise<{ usd: number; cached: boolean } | null> {
  const cacheKey = `cg:token:${mint}:usd`;
  const cached = await readFreshCache(admin, cacheKey);
  if (cached && Number(cached.usd) > 0) {
    return { usd: Number(cached.usd), cached: true };
  }

  const { status, body } = await cgGet(
    `/simple/token_price/solana?contract_addresses=${encodeURIComponent(mint)}&vs_currencies=usd`,
    apiKey,
  );
  if (status === 404) return null;
  if (status < 200 || status >= 300) return null;

  // Solana addresses are case-sensitive. CoinGecko sometimes lowercases the key.
  const entry = body?.[mint] ?? body?.[mint.toLowerCase()] ?? (body && typeof body === "object" ? Object.values(body)[0] : null);
  const usd = Number((entry as { usd?: unknown } | null)?.usd);
  if (usd > 0) {
    await writeCache(admin, cacheKey, { usd }, QUOTE_CACHE_SECONDS);
    return { usd, cached: false };
  }

  // $RHOZE has no coin page, so /simple/token_price is empty.
  // The deepest pool's price is the fallback.
  const pools = await cgGet(
    `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`,
    apiKey,
  );
  if (pools.status < 200 || pools.status >= 300) return null;
  const top = pickTopPool(pools.body, mint);
  if (!(top?.priceUsd && top.priceUsd > 0)) return null;
  await writeCache(admin, cacheKey, { usd: top.priceUsd }, QUOTE_CACHE_SECONDS);
  return { usd: top.priceUsd, cached: false };
}

