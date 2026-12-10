/**
 * Rhozeland Backer conversion and liquidity rules.
 * Edge functions and the Vitest suite both import this file so the desk
 * cannot show one number and settle another.
 */

export type QuoteCurrency = "cad" | "usd" | "sol";

export interface Rates {
  solCad: number;
  solUsd: number;
}

export interface QuoteInput {
  amount: number;
  currency: QuoteCurrency | string;
}

export interface QuoteResult {
  inputAmount: number;
  inputCurrency: QuoteCurrency;
  amountCad: number;
  amountUsd: number;
  amountSol: number;
  lamports: number;
  rateSolCad: number;
  rateSolUsd: number;
}

export interface PoolStats {
  reserveUsd: number;
  volume24hUsd: number;
}

export interface LiquidityThresholds {
  minReserveUsd: number;
  minVolume24hUsd: number;
}

export interface LiquidityResult {
  pass: boolean;
  reserveUsd: number;
  volume24hUsd: number;
  poolCount: number;
  reasons: string[];
}

/** A project with no mint. liquidity-check returns this instead of an error. */
export const NO_TOKEN_LINKED = {
  pass: null,
  reason: "No token linked",
} as const;

/** One SOL in lamports. Settlement uses this integer, not a float. */
export const LAMPORTS_PER_SOL = 1_000_000_000;

/** A quote older than this must be fetched again before Devnet settlement. */
export const QUOTE_MAX_AGE_MS = 15 * 60 * 1000;

/**
 * Default pool gates. The liquidity-check function can override these with
 * LIQUIDITY_MIN_RESERVE_USD and LIQUIDITY_MIN_VOLUME_24H_USD.
 */
export const DEFAULT_LIQUIDITY_THRESHOLDS: LiquidityThresholds = {
  minReserveUsd: 1000,
  minVolume24hUsd: 250,
};

const MAX_INPUT = 1_000_000;
const MAX_SOL = 100_000;

export function roundFiat(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function solToLamports(sol: number): number {
  if (!Number.isFinite(sol) || sol < 0) {
    throw new Error("SOL amount is not a usable number");
  }
  return Math.round(sol * LAMPORTS_PER_SOL);
}

/**
 * Turn a typed amount into CAD, USD, and SOL.
 * SOL is rounded to the nearest lamport so the wallet and the row match.
 */
export function convertQuote(input: QuoteInput, rates: Rates): QuoteResult {
  const currency = String(input.currency ?? "").trim().toLowerCase();
  const amount = typeof input.amount === "number" ? input.amount : Number(input.amount);

  if (currency !== "cad" && currency !== "usd" && currency !== "sol") {
    throw new Error("Currency must be CAD, USD, or SOL");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be greater than zero");
  }
  if (amount > MAX_INPUT) {
    throw new Error("Amount is too large for a Devnet test backing");
  }
  if (!(rates.solCad > 0) || !(rates.solUsd > 0) || !Number.isFinite(rates.solCad) || !Number.isFinite(rates.solUsd)) {
    throw new Error("SOL rates must be positive");
  }

  let cad = 0;
  let usd = 0;
  let sol = 0;
  if (currency === "cad") {
    cad = amount;
    usd = amount * (rates.solUsd / rates.solCad);
    sol = amount / rates.solCad;
  } else if (currency === "usd") {
    usd = amount;
    cad = amount * (rates.solCad / rates.solUsd);
    sol = amount / rates.solUsd;
  } else {
    sol = amount;
    usd = amount * rates.solUsd;
    cad = amount * rates.solCad;
  }

  if (sol > MAX_SOL) {
    throw new Error("Converted SOL amount is unreasonably large");
  }

  const lamports = solToLamports(sol);
  if (lamports < 1) {
    throw new Error("Amount is too small to settle on Solana");
  }

  return {
    inputAmount: amount,
    inputCurrency: currency,
    amountCad: roundFiat(cad),
    amountUsd: roundFiat(usd),
    amountSol: lamports / LAMPORTS_PER_SOL,
    lamports,
    rateSolCad: rates.solCad,
    rateSolUsd: rates.solUsd,
  };
}

/** True when the CoinGecko quote is still young enough to settle. */
export function quoteIsFresh(quotedAtIso: string, nowMs: number): boolean {
  const quotedAt = new Date(quotedAtIso).getTime();
  if (!Number.isFinite(quotedAt) || !Number.isFinite(nowMs)) return false;
  const age = nowMs - quotedAt;
  // Two minutes of clock skew is enough. A future stamp is not a fresh quote.
  return age <= QUOTE_MAX_AGE_MS && age >= -2 * 60 * 1000;
}

/**
 * True when the stored lamports still match a freshly computed quote.
 * Five percent covers a normal price tick. A tampered row falls outside it.
 */
export function quoteDriftOk(storedLamports: number, freshLamports: number): boolean {
  if (!(storedLamports > 0) || !(freshLamports > 0)) return false;
  if (!Number.isFinite(storedLamports) || !Number.isFinite(freshLamports)) return false;
  return Math.abs(freshLamports - storedLamports) / freshLamports <= 0.05;
}

/**
 * Same 1% shortfall tolerance as verify-sol-payment, plus a 5% ceiling so a
 * much larger transfer cannot be recorded as a smaller quote.
 */
export function paymentWithinQuote(receivedLamports: number, quotedLamports: number): boolean {
  if (!Number.isInteger(receivedLamports) || !Number.isInteger(quotedLamports)) return false;
  if (receivedLamports <= 0 || quotedLamports <= 0) return false;
  const minOk = Math.floor(quotedLamports * 0.99);
  const maxOk = Math.ceil(quotedLamports * 1.05);
  return receivedLamports >= minOk && receivedLamports <= maxOk;
}

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : 0;
}

/** Read reserve and 24h volume out of a CoinGecko on-chain pools payload. */
export function parsePoolList(body: unknown): PoolStats[] {
  if (!body || typeof body !== "object") return [];
  const data = (body as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const pools: PoolStats[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const attr = (row as { attributes?: unknown }).attributes;
    if (!attr || typeof attr !== "object") continue;
    const record = attr as { reserve_in_usd?: unknown; volume_usd?: unknown };
    let volume = 0;
    if (record.volume_usd && typeof record.volume_usd === "object") {
      volume = toNumber((record.volume_usd as { h24?: unknown }).h24);
    }
    pools.push({
      reserveUsd: toNumber(record.reserve_in_usd),
      volume24hUsd: volume,
    });
  }
  return pools;
}

/**
 * Pass when the deepest pool clears both gates.
 * Reasons always explain the pass or the miss. The badge shows them as-is.
 */
/** Recent verified backings count five times a view. The SQL feed uses this same formula. */
export function trendingScore(recentBackings: number, views: number): number {
  const backings = Number.isFinite(recentBackings) && recentBackings > 0 ? recentBackings : 0;
  const seen = Number.isFinite(views) && views > 0 ? views : 0;
  return backings * 5 + seen;
}

export interface PoolDetail {
  address: string;
  name: string | null;
  reserveUsd: number;
  volume24hUsd: number;
  /** USD price of the linked mint, taken from this pool when the coin page is empty. */
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  poolCreatedAt: string | null;
}

export interface TokenSnapshot {
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  reserveUsd: number | null;
  /** GeckoTerminal score, when CoinGecko sends one. */
  gtScore: number | null;
}

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface TokenTrade {
  time: string;
  kind: string;
  volumeUsd: number;
  tx: string | null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function positiveOrNull(value: unknown): number | null {
  const n = toNumber(value);
  return n > 0 ? n : null;
}

/** Read the token card fields off a CoinGecko on-chain token payload. */
export function parseTokenSnapshot(body: unknown): TokenSnapshot {
  const empty: TokenSnapshot = {
    name: null,
    symbol: null,
    imageUrl: null,
    priceUsd: null,
    fdvUsd: null,
    marketCapUsd: null,
    volume24hUsd: null,
    reserveUsd: null,
    gtScore: null,
  };
  if (!body || typeof body !== "object") return empty;
  const attributes = (body as { data?: { attributes?: unknown } }).data?.attributes;
  if (!attributes || typeof attributes !== "object") return empty;
  const row = attributes as Record<string, unknown>;
  const volume = row.volume_usd;
  return {
    name: textOrNull(row.name),
    symbol: textOrNull(row.symbol),
    imageUrl: textOrNull(row.image_url),
    priceUsd: positiveOrNull(row.price_usd),
    fdvUsd: positiveOrNull(row.fdv_usd),
    marketCapUsd: positiveOrNull(row.market_cap_usd),
    volume24hUsd: volume && typeof volume === "object" ? positiveOrNull((volume as { h24?: unknown }).h24) : null,
    reserveUsd: positiveOrNull(row.total_reserve_in_usd),
    gtScore: positiveOrNull(row.gt_score),
  };
}

function relationMatchesMint(row: unknown, side: "base_token" | "quote_token", mint: string): boolean {
  if (!row || typeof row !== "object") return false;
  const id = (row as { relationships?: Record<string, { data?: { id?: unknown } }> })
    .relationships?.[side]?.data?.id;
  if (typeof id !== "string") return false;
  return id === mint || id.endsWith(`_${mint}`);
}

/**
 * Deepest pool by reserve. Price comes from the side that is the mint.
 * A pump.fun coin often has no coin page, so this pool price is the quote.
 */
export function pickTopPool(body: unknown, mint?: string): PoolDetail | null {
  if (!body || typeof body !== "object") return null;
  const data = (body as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  let best: PoolDetail | null = null;
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const attributes = (row as { attributes?: unknown }).attributes;
    if (!attributes || typeof attributes !== "object") continue;
    const record = attributes as Record<string, unknown>;
    const address = textOrNull(record.address);
    if (!address) continue;
    const volume = record.volume_usd;
    const quoteSide = mint && relationMatchesMint(row, "quote_token", mint);
    const priceUsd = quoteSide
      ? positiveOrNull(record.quote_token_price_usd)
      : positiveOrNull(record.base_token_price_usd);
    const pool: PoolDetail = {
      address,
      name: textOrNull(record.name),
      reserveUsd: toNumber(record.reserve_in_usd),
      volume24hUsd: volume && typeof volume === "object" ? toNumber((volume as { h24?: unknown }).h24) : 0,
      priceUsd,
      fdvUsd: positiveOrNull(record.fdv_usd),
      marketCapUsd: positiveOrNull(record.market_cap_usd),
      poolCreatedAt: textOrNull(record.pool_created_at),
    };
    if (!best || pool.reserveUsd > best.reserveUsd) best = pool;
  }
  return best;
}

/** Hourly candles. CoinGecko sends [time, open, high, low, close, volume]. */
export function parseOhlcv(body: unknown): Candle[] {
  if (!body || typeof body !== "object") return [];
  const list = (body as { data?: { attributes?: { ohlcv_list?: unknown } } }).data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  const candles: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const candle = {
      t: toNumber(row[0]),
      o: toNumber(row[1]),
      h: toNumber(row[2]),
      l: toNumber(row[3]),
      c: toNumber(row[4]),
      v: toNumber(row[5]),
    };
    if (candle.t > 0 && candle.c > 0) candles.push(candle);
  }
  candles.sort((a, b) => a.t - b.t);
  return candles;
}

/** Newest trades first. These are market prints, not Devnet backings. */
export function parseTrades(body: unknown): TokenTrade[] {
  if (!body || typeof body !== "object") return [];
  const data = (body as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  const trades: TokenTrade[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const attributes = (row as { attributes?: unknown }).attributes;
    if (!attributes || typeof attributes !== "object") continue;
    const record = attributes as Record<string, unknown>;
    trades.push({
      time: textOrNull(record.block_timestamp) ?? "",
      kind: textOrNull(record.kind) ?? "trade",
      volumeUsd: toNumber(record.volume_in_usd),
      tx: textOrNull(record.tx_hash),
    });
    if (trades.length >= 8) break;
  }
  return trades;
}

export function evaluateLiquidity(
  pools: PoolStats[],
  thresholds: LiquidityThresholds = DEFAULT_LIQUIDITY_THRESHOLDS,
): LiquidityResult {
  if (!pools.length) {
    return {
      pass: false,
      reserveUsd: 0,
      volume24hUsd: 0,
      poolCount: 0,
      reasons: ["No liquidity pools found for this mint."],
    };
  }

  let deepest = pools[0];
  for (const pool of pools) {
    if (pool.reserveUsd > deepest.reserveUsd) deepest = pool;
  }

  const reasons: string[] = [];
  const thin = deepest.reserveUsd < thresholds.minReserveUsd;
  // A quiet pool is not a crash. Zero volume is "no trading yet", not a broken check.
  if (thin) {
    reasons.push(`Thin liquidity. Reserve is below the minimum of ${thresholds.minReserveUsd} USD.`);
  } else if (deepest.reserveUsd < 10_000) {
    reasons.push("Thin liquidity. The deepest pool is small.");
  }
  if (!(deepest.volume24hUsd > 0)) {
    reasons.push("No trading yet.");
  } else if (deepest.volume24hUsd < thresholds.minVolume24hUsd) {
    reasons.push(`24h volume is below the minimum of ${thresholds.minVolume24hUsd} USD.`);
  }
  const pass = !thin && !(deepest.volume24hUsd > 0 && deepest.volume24hUsd < thresholds.minVolume24hUsd);
  if (pass && !reasons.some((reason) => reason.startsWith("Thin") || reason === "No trading yet.")) {
    reasons.push("The deepest pool clears the reserve and 24h volume minimums.");
  }

  return {
    pass,
    reserveUsd: deepest.reserveUsd,
    volume24hUsd: deepest.volume24hUsd,
    poolCount: pools.length,
    reasons,
  };
}

