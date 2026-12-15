/**
 * A second public read for holders and market value.
 * Used only when the house metrics call does not include those numbers.
 * A pool's fully diluted figure fills market value when no separate market cap is published.
 */

export type PublicTokenRead = {
  holders: number | null;
  marketUsd: number | null;
  symbol: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

function num(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/** Pull holders, a market figure, and a symbol out of the public token payload. */
export function parsePublicToken(info: unknown, pools: unknown): PublicTokenRead {
  const attributes = asRecord(asRecord(asRecord(info)?.data)?.attributes);
  const list = asRecord(pools)?.data;
  const first = Array.isArray(list) ? asRecord(list[0]) : null;
  const pool = asRecord(first?.attributes);
  const holders = asRecord(attributes?.holders);
  return {
    holders: num(holders?.count),
    marketUsd: num(pool?.market_cap_usd) ?? num(pool?.fdv_usd),
    symbol: typeof attributes?.symbol === "string" ? attributes.symbol : null,
  };
}

export async function readPublicToken(mint: string): Promise<PublicTokenRead> {
  const base = `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${encodeURIComponent(mint)}`;
  const [info, pools] = await Promise.all([
    fetch(`${base}/info`).then((response) => (response.ok ? response.json() : null)).catch(() => null),
    fetch(`${base}/pools?page=1`).then((response) => (response.ok ? response.json() : null)).catch(() => null),
  ]);
  return parsePublicToken(info, pools);
}
