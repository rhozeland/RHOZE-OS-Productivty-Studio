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

async function readJson(url: string): Promise<unknown | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(url);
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
  const tokenBody = await readJson(base);
  const poolBody = await readJson(`${base}/pools?page=1`);
  const infoBody = await readJson(`${base}/info`);
  const token = attrs(tokenBody);
  const pools = (poolBody ?? {}) as { data?: { id?: string; attributes?: Record<string, unknown> }[] };
  const info = attrs(infoBody);
  const pool = pools?.data?.[0];
  const poolAttrs = pool?.attributes ?? {};
  const poolId = typeof pool?.id === "string" ? pool.id.split("_").pop() : "";
  let candles: Candle[] = [];
  if (poolId) {
    const body = await readJson(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${poolId}/ohlcv/hour?aggregate=1&limit=168&currency=usd`);
    if (body) {
      const list = (body as { data?: { attributes?: { ohlcv_list?: number[][] } } }).data?.attributes?.ohlcv_list;
      if (Array.isArray(list)) {
        candles = list.map((row: number[]) => ({ t: row[0], c: row[4] })).filter((row: Candle) => Number.isFinite(row.c)).reverse();
      }
    }
  }
  return {
    mint: entry.mint,
    label: entry.label,
    priceUsd: num(token.price_usd) ?? num(poolAttrs.base_token_price_usd),
    marketCapUsd: num(token.market_cap_usd) ?? num(poolAttrs.market_cap_usd),
    fdvUsd: num(token.fdv_usd) ?? num(poolAttrs.fdv_usd),
    volume24hUsd: num((token.volume_usd as { h24?: unknown } | undefined)?.h24) ?? num(poolAttrs.volume_usd && (poolAttrs.volume_usd as { h24?: unknown }).h24),
    liquidityUsd: num(token.total_reserve_in_usd) ?? num(poolAttrs.reserve_in_usd),
    holders: num((info.holders as { count?: unknown } | undefined)?.count),
    candles,
  };
}

function empty(mint: string, label: string): StudioToken {
  return { mint, label, priceUsd: null, marketCapUsd: null, fdvUsd: null, volume24hUsd: null, liquidityUsd: null, holders: null, candles: [] };
}

function fromServer(mint: string, label: string, body: Record<string, unknown>): StudioToken | null {
  if (body.available === false || body.priceUsd == null) return null;
  const candles = Array.isArray(body.candles) ? body.candles.flatMap((row) => {
    const item = row as { t?: unknown; c?: unknown };
    const t = Number(item.t);
    const c = Number(item.c);
    return Number.isFinite(t) && Number.isFinite(c) ? [{ t, c }] : [];
  }) : [];
  return {
    mint,
    label,
    priceUsd: num(body.priceUsd),
    marketCapUsd: num(body.marketCapUsd),
    fdvUsd: num(body.fdvUsd),
    volume24hUsd: num(body.volume24hUsd),
    liquidityUsd: num(body.liquidityUsd),
    holders: num(body.holders),
    candles,
  };
}

async function readServer(mint: string, label: string): Promise<StudioToken | null> {
  try {
    const { data, error } = await supabase.functions.invoke("studio-market", { body: { mint } });
    if (error || !data || typeof data !== "object") return null;
    return fromServer(mint, label, data as Record<string, unknown>);
  } catch {
    return null;
  }
}

function remember(mint: string, token: StudioToken): StudioToken {
  if (token.priceUsd != null || token.liquidityUsd != null) memory.set(mint, { at: Date.now(), token });
  return token;
}

/** One minute in memory. Server cache first, then the public on-chain read. Never throws. */
export function loadStudioToken(mint: string, label: string): Promise<StudioToken> {
  const hit = memory.get(mint);
  if (hit && Date.now() - hit.at < 60_000) return Promise.resolve(hit.token);
  const pending = inflight.get(mint);
  if (pending) return pending;
  const job = oneAtATime(async () => {
    const server = await readServer(mint, label);
    if (server?.priceUsd != null) return remember(mint, server);
    try {
      return remember(mint, await fromChain({ mint, label }));
    } catch {
      return empty(mint, label);
    }
  }).finally(() => { inflight.delete(mint); });
  inflight.set(mint, job);
  return job;
}
