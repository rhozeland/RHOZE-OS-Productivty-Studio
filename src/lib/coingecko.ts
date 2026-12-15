/**
 * Public price and liquidity reads for RhozeOS.
 * CAD per SOL comes from the free CoinGecko price route.
 * Token and pool figures try CoinGecko onchain when a demo key is set,
 * then the public GeckoTerminal host. CoinGecko rejects keyless onchain calls.
 * A failed read returns null. Screens say "Data unavailable" and never invent a number.
 */
export const COINGECKO_API = "https://api.coingecko.com/api/v3";
export const GECKOTERMINAL_API = "https://api.geckoterminal.com/api/v2";

/** React Query keeps a successful read fresh for one minute. */
export const COINGECKO_STALE_MS = 60_000;

export const DATA_UNAVAILABLE = "Data unavailable";
export const RATE_SOURCE_LABEL = "Rate source: CoinGecko";

/**
 * Liquidity check bands, in USD of the deepest pool.
 * none: no pool, or the deepest pool holds nothing.
 * thin: some reserve, under the healthy line.
 * healthy: deepest pool reserve is at least this amount.
 */
export const LIQUIDITY_HEALTHY_RESERVE_USD = 10_000;

/** Public mints shown on tokenized project pages. Server Incognito hides its ticker. */
export const KNOWN_MINTS = {
  rhoze: "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump",
  solstalgia: "BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump",
  serverIncognito: "FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump",
} as const;

const HIDDEN_MINTS = new Set<string>([KNOWN_MINTS.serverIncognito]);
const HIDDEN_SYMBOL = /^(indo|\$indo)$/i;
const HIDDEN_COPY = /pump\.fun|indol[eé]stic|\$indo|\bjason\b/i;

export type LiquidityStatus = "healthy" | "thin" | "none";

export type SolCadQuote = {
  /** Canadian dollars for one SOL. */
  solCad: number;
  /** When CoinGecko last printed this rate. */
  quotedAt: string;
  source: "coingecko";
};

export type TokenPool = {
  address: string;
  priceUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
};

export type TokenProof = {
  mint: string;
  /** Null when the ticker must not be shown. */
  symbol: string | null;
  priceUsd: number | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  /** Null when the pool list did not load. Zero means the list loaded and was empty. */
  poolCount: number | null;
  /** Null when the pool list did not load, so the screen must not guess a band. */
  liquidity: LiquidityStatus | null;
  pools: TokenPool[];
  source: "coingecko";
};

export type CoinGeckoOptions = {
  fetchImpl?: typeof fetch;
  /** Pass null to force a keyless call. Omit to read VITE_COINGECKO_API_KEY. */
  apiKey?: string | null;
};

type JsonResult = { ok: boolean; body: unknown };

function demoKey(options: CoinGeckoOptions): string | null {
  if (options.apiKey !== undefined) {
    const explicit = options.apiKey?.trim();
    return explicit ? explicit : null;
  }
  const fromEnv = import.meta.env.VITE_COINGECKO_API_KEY;
  return typeof fromEnv === "string" && fromEnv.trim() ? fromEnv.trim() : null;
}

function headers(apiKey: string | null): HeadersInit {
  const result: Record<string, string> = { accept: "application/json" };
  // Optional demo key. The free CAD price works without it.
  if (apiKey) result["x-cg-demo-api-key"] = apiKey;
  return result;
}

async function readJson(url: string, options: CoinGeckoOptions, apiKey: string | null): Promise<JsonResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(url, { headers: headers(apiKey) });
    if (!response.ok) return { ok: false, body: null };
    return { ok: true, body: await response.json() };
  } catch {
    return { ok: false, body: null };
  }
}

function finite(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? number : null;
}

function positive(value: unknown): number | null {
  const number = finite(value);
  return number != null && number > 0 ? number : null;
}

function volumeOf(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  return finite((value as { h24?: unknown }).h24);
}

function attributesOf(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object") return null;
  const data = (body as { data?: unknown }).data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const attributes = (data as { attributes?: unknown }).attributes;
  if (!attributes || typeof attributes !== "object") return null;
  return attributes as Record<string, unknown>;
}

function poolRows(body: unknown): Record<string, unknown>[] {
  if (!body || typeof body !== "object") return [];
  const data = (body as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  const rows: Record<string, unknown>[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const attributes = (row as { attributes?: unknown }).attributes;
    if (attributes && typeof attributes === "object") rows.push(attributes as Record<string, unknown>);
  }
  return rows;
}

/** Hide tickers and names that must never appear on screen. */
export function publicSymbol(symbol: unknown, mint: string): string | null {
  // Known coins keep a fixed label. Server Incognito never shows a ticker.
  if (mint === KNOWN_MINTS.rhoze) return "$RHOZE";
  if (mint === KNOWN_MINTS.solstalgia) return "$SOLSTALGIA";
  if (HIDDEN_MINTS.has(mint)) return null;
  if (typeof symbol !== "string") return null;
  const trimmed = symbol.trim();
  if (!trimmed || HIDDEN_SYMBOL.test(trimmed) || HIDDEN_COPY.test(trimmed)) return null;
  return trimmed.startsWith("$") ? trimmed : `$${trimmed}`;
}

export function liquidityStatus(poolCount: number, reserveUsd: number | null): LiquidityStatus | null {
  if (poolCount <= 0) return "none";
  if (reserveUsd == null) return null;
  if (!(reserveUsd > 0)) return "none";
  if (reserveUsd >= LIQUIDITY_HEALTHY_RESERVE_USD) return "healthy";
  return "thin";
}

/** SOL bought by a CAD amount at the live CAD-per-SOL rate. */
export function cadToSol(amountCad: number, solCad: number): number | null {
  if (!(amountCad > 0) || !(solCad > 0)) return null;
  return amountCad / solCad;
}

/**
 * One collaborator's slice of a CAD pool, then the same slice in SOL.
 * The fee comes off the pool first. Nothing here moves money.
 */
export function splitShare(
  poolCad: number,
  feeBps: number,
  percent: number,
  solCad: number | null,
): { cad: number; sol: number | null } | null {
  if (!(poolCad > 0) || !Number.isFinite(percent) || percent < 0) return null;
  const fee = Number.isFinite(feeBps) && feeBps > 0 ? Math.min(feeBps, 10_000) : 0;
  const distributable = poolCad * (1 - fee / 10_000);
  const cad = (distributable * percent) / 100;
  const sol = solCad != null && solCad > 0 ? cad / solCad : null;
  return { cad, sol };
}

/** Live CAD price of one SOL. Null when CoinGecko does not answer. */
export async function fetchSolCadQuote(options: CoinGeckoOptions = {}): Promise<SolCadQuote | null> {
  const apiKey = demoKey(options);
  const url = `${COINGECKO_API}/simple/price?ids=solana&vs_currencies=cad&include_last_updated_at=true`;
  const { ok, body } = await readJson(url, options, apiKey);
  if (!ok || !body || typeof body !== "object") return null;
  const row = (body as { solana?: unknown }).solana;
  if (!row || typeof row !== "object") return null;
  const solCad = positive((row as { cad?: unknown }).cad);
  if (solCad == null) return null;
  const updated = finite((row as { last_updated_at?: unknown }).last_updated_at);
  const quotedAt = updated != null && updated > 0
    ? new Date(updated * 1000).toISOString()
    : new Date().toISOString();
  return { solCad, quotedAt, source: "coingecko" };
}

function parsePools(body: unknown): TokenPool[] {
  return poolRows(body).map((row) => ({
    address: typeof row.address === "string" ? row.address : "",
    priceUsd: positive(row.base_token_price_usd) ?? positive(row.token_price_usd),
    reserveUsd: finite(row.reserve_in_usd),
    volume24hUsd: volumeOf(row.volume_usd),
  })).filter((pool) => pool.address.length > 0);
}

function deepestReserve(pools: TokenPool[]): number | null {
  let best: number | null = null;
  for (const pool of pools) {
    if (pool.reserveUsd == null) continue;
    if (best == null || pool.reserveUsd > best) best = pool.reserveUsd;
  }
  return best;
}

/**
 * Token price, pool reserve, 24h volume, and pool count for a Solana mint.
 * Null when neither host returns a token or a pool list.
 */
export async function fetchTokenProof(mint: string, options: CoinGeckoOptions = {}): Promise<TokenProof | null> {
  const trimmed = mint.trim();
  if (!trimmed) return null;
  const apiKey = demoKey(options);
  const encoded = encodeURIComponent(trimmed);
  let tokenBody: unknown = null;
  let poolsBody: unknown = null;

  // A demo key unlocks CoinGecko's own onchain route. Without it, that route is a 401.
  if (apiKey) {
    const tokenUrl = `${COINGECKO_API}/onchain/networks/solana/tokens/${encoded}`;
    const poolsUrl = `${COINGECKO_API}/onchain/networks/solana/tokens/${encoded}/pools`;
    const [tokenRes, poolsRes] = await Promise.all([
      readJson(tokenUrl, options, apiKey),
      readJson(poolsUrl, options, apiKey),
    ]);
    if (tokenRes.ok) tokenBody = tokenRes.body;
    if (poolsRes.ok) poolsBody = poolsRes.body;
  }

  // Same fields, public host. Used when there is no key or CoinGecko onchain refused the key.
  if (!tokenBody || !poolsBody) {
    const tokenUrl = `${GECKOTERMINAL_API}/networks/solana/tokens/${encoded}`;
    const poolsUrl = `${GECKOTERMINAL_API}/networks/solana/tokens/${encoded}/pools?page=1`;
    const [tokenRes, poolsRes] = await Promise.all([
      tokenBody ? Promise.resolve(null) : readJson(tokenUrl, options, null),
      poolsBody ? Promise.resolve(null) : readJson(poolsUrl, options, null),
    ]);
    if (!tokenBody && tokenRes?.ok) tokenBody = tokenRes.body;
    if (!poolsBody && poolsRes?.ok) poolsBody = poolsRes.body;
  }

  const token = attributesOf(tokenBody);
  const poolsKnown = poolsBody != null;
  const pools = parsePools(poolsBody).sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0));
  if (!token && !poolsKnown) return null;

  const deepest = deepestReserve(pools);
  // Prefer the deepest pool. The token's own reserve is only a display fallback.
  const reserveUsd = deepest ?? (token ? finite(token.total_reserve_in_usd) : null);
  const priceUsd = (token ? positive(token.price_usd) : null) ?? pools.find((pool) => pool.priceUsd != null)?.priceUsd ?? null;
  const volume24hUsd = (token ? volumeOf(token.volume_usd) : null) ?? pools.find((pool) => pool.volume24hUsd != null)?.volume24hUsd ?? null;

  return {
    mint: trimmed,
    symbol: publicSymbol(token?.symbol, trimmed),
    priceUsd,
    reserveUsd,
    volume24hUsd,
    poolCount: poolsKnown ? pools.length : null,
    liquidity: poolsKnown ? liquidityStatus(pools.length, deepest) : null,
    pools: pools.slice(0, 5),
    source: "coingecko",
  };
}
