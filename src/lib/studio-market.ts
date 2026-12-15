/**
 * Studio market read. The browser asks the cached server function first.
 * If that function is not deployed yet, it reads CoinGecko's public on-chain host.
 * A miss stays "Not available". Nothing here is shown on the public pitch.
 */
import { supabase } from "@/integrations/supabase/client";
export type Candle = { t: number; c: number };

export type StudioToken = {
  mint: string;
  label: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  holders: number | null;
  candles: Candle[];
};

export const STUDIO_TOKENS = [
  { slug: "solstalgia-mall", label: "$SOLSTALGIA", mint: "BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump" },
  { slug: "server-incognito", label: "Server Incognito", mint: "FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump" },
  { slug: "rhozeland-house", label: "$RHOZE", mint: "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump" },
] as const;

const memory = new Map<string, { at: number; token: StudioToken }>();
const inflight = new Map<string, Promise<StudioToken>>();

function num(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function attrs(body: unknown): Record<string, unknown> {
  const data = (body as { data?: { attributes?: Record<string, unknown> } })?.data;
  return data?.attributes ?? {};
}

export function money(value: number | null): string {
  if (value == null) return "Not available";
  if (value >= 1000) return `$${Math.round(value).toLocaleString("en-CA")}`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toPrecision(3)}`;
}

let queue: Promise<unknown> = Promise.resolve();

function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

async function readJson(call: { url: string }): Promise<unknown | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(call.url);
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      continue;
    }
    if (!res.ok) return null;
    return res.json();
  }
  return null;
}

async function fromChain(entry: { label: string; mint: string }): Promise<StudioToken> {
  const base = `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${entry.mint}`;
  const tokenBody = await readJson({ url: base });
  const poolBody = await readJson({ url: `${base}/pools?page=1` });
  const infoBody = await readJson({ url: `${base}/info` });
  const token = attrs(tokenBody);
  const pools = (poolBody ?? {}) as { data?: { id?: string; attributes?: Record<string, unknown> }[] };
  const info = attrs(infoBody);
  const pool = pools?.data?.[0];
  const poolAttrs = pool?.attributes ?? {};
  const poolId = typeof pool?.id === "string" ? pool.id.split("_").pop() : "";
  const candles = poolId ? closes(await readJson({ url: `https://api.geckoterminal.com/api/v2/networks/solana/pools/${poolId}/ohlcv/hour?aggregate=1&limit=168&currency=usd` })) : [];
  return {
    mint: entry.mint,
    label: entry.label,
    priceUsd: pickNum(token.price_usd, poolAttrs.base_token_price_usd),
    marketCapUsd: pickNum(token.market_cap_usd, poolAttrs.market_cap_usd),
    fdvUsd: pickNum(token.fdv_usd, poolAttrs.fdv_usd),
    volume24hUsd: volume24(token, poolAttrs),
    liquidityUsd: pickNum(token.total_reserve_in_usd, poolAttrs.reserve_in_usd),
    holders: holderCount(info),
    candles,
  };
}

function pickNum(primary: unknown, fallback: unknown): number | null {
  const first = num(primary);
  if (first != null) return first;
  return num(fallback);
}

function volume24(token: Record<string, unknown>, pool: Record<string, unknown>): number | null {
  const fromToken = hourOf(token.volume_usd);
  if (fromToken != null) return fromToken;
  return hourOf(pool.volume_usd);
}

function hourOf(bag: unknown): number | null {
  if (!bag) return null;
  if (typeof bag !== "object") return null;
  return num((bag as { h24?: unknown }).h24);
}

function holderCount(info: Record<string, unknown>): number | null {
  const holders = info.holders;
  if (!holders) return null;
  if (typeof holders !== "object") return null;
  return num((holders as { count?: unknown }).count);
}

function closes(body: unknown): Candle[] {
  const list = (body as { data?: { attributes?: { ohlcv_list?: number[][] } } } | null)?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  const candles: Candle[] = [];
  for (const row of list) {
    if (!Number.isFinite(row[4])) continue;
    candles.push({ t: row[0], c: row[4] });
  }
  return candles.reverse();
}

function blank(entry: { mint: string; label: string }): StudioToken {
  return { mint: entry.mint, label: entry.label, priceUsd: null, marketCapUsd: null, fdvUsd: null, volume24hUsd: null, liquidityUsd: null, holders: null, candles: [] };
}

function hasPrice(body: Record<string, unknown>): boolean {
  if (body.available === false) return false;
  return body.priceUsd != null;
}

function fromServer(entry: { mint: string; label: string }, body: Record<string, unknown>): StudioToken | null {
  if (!hasPrice(body)) return null;
  const candles = Array.isArray(body.candles) ? body.candles.flatMap((row) => {
    const item = row as { t?: unknown; c?: unknown };
    const t = Number(item.t);
    const c = Number(item.c);
    return Number.isFinite(t) && Number.isFinite(c) ? [{ t, c }] : [];
  }) : [];
  return {
    mint: entry.mint,
    label: entry.label,
    priceUsd: num(body.priceUsd),
    marketCapUsd: num(body.marketCapUsd),
    fdvUsd: num(body.fdvUsd),
    volume24hUsd: num(body.volume24hUsd),
    liquidityUsd: num(body.liquidityUsd),
    holders: num(body.holders),
    candles,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

async function readServer(entry: { mint: string; label: string }): Promise<StudioToken | null> {
  try {
    const { data, error } = await supabase.functions.invoke("studio-market", { body: { mint: entry.mint } });
    if (error) return null;
    const body = asRecord(data);
    if (!body) return null;
    return fromServer(entry, body);
  } catch {
    return null;
  }
}

function remember(token: StudioToken): StudioToken {
  if (token.priceUsd != null) memory.set(token.mint, { at: Date.now(), token });
  else if (token.liquidityUsd != null) memory.set(token.mint, { at: Date.now(), token });
  return token;
}

async function fetchToken(entry: { mint: string; label: string }): Promise<StudioToken> {
  const server = await readServer(entry);
  if (server?.priceUsd != null) return remember(server);
  try {
    return remember(await fromChain(entry));
  } catch {
    return blank(entry);
  }
}

/** One minute in memory. Server cache first, then the public on-chain read. Never throws. */
export function loadStudioToken(entry: { mint: string; label: string }): Promise<StudioToken> {
  const hit = memory.get(entry.mint);
  if (hit && Date.now() - hit.at < 60_000) return Promise.resolve(hit.token);
  const pending = inflight.get(entry.mint);
  if (pending) return pending;
  const job = oneAtATime(() => fetchToken(entry)).finally(() => { inflight.delete(entry.mint); });
  inflight.set(entry.mint, job);
  return job;
}
