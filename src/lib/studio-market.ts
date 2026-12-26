/**
 * Studio prices come from the studio-market function only.
 * The browser never calls CoinGecko. The key stays on the server.
 */
import { supabase } from "@/integrations/supabase/client";

export type Candle = { t: number; c: number };

export type StudioToken = {
  mint: string;
  label: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  capIsFdv: boolean;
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

function num(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

export function money(value: number | null): string {
  // Zero is an empty feed, not a real price. Hide it instead of printing $0.
  if (value == null || value === 0) return "";
  if (value >= 1000) return `$${Math.round(value).toLocaleString("en-CA")}`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toPrecision(3)}`;
}

function asToken(entry: { mint: string; label: string }, body: Record<string, unknown>): StudioToken | null {
  const priceUsd = num(body.priceUsd);
  if (priceUsd == null) return null;
  const candles = Array.isArray(body.candles) ? body.candles.flatMap((row) => {
    const item = row as { t?: unknown; c?: unknown };
    const t = Number(item.t);
    const c = Number(item.c);
    return Number.isFinite(t) && Number.isFinite(c) ? [{ t, c }] : [];
  }) : [];
  return {
    mint: entry.mint,
    label: entry.label,
    priceUsd,
    marketCapUsd: num(body.marketCapUsd),
    fdvUsd: num(body.fdvUsd),
    capIsFdv: body.capIsFdv === true,
    volume24hUsd: num(body.volume24hUsd),
    liquidityUsd: num(body.liquidityUsd),
    holders: num(body.holders),
    candles,
  };
}

/** One minute in memory. Throws when the server has no price yet, so the card keeps checking. */
export async function loadStudioToken(entry: { mint: string; label: string }): Promise<StudioToken> {
  const hit = memory.get(entry.mint);
  if (hit && Date.now() - hit.at < 60_000) return hit.token;
  const { data, error } = await supabase.functions.invoke("studio-market", { body: { mint: entry.mint } });
  if (error || !data || typeof data !== "object") throw new Error("CoinGecko did not answer.");
  const token = asToken(entry, data as Record<string, unknown>);
  if (!token) throw new Error("CoinGecko did not answer.");
  memory.set(entry.mint, { at: Date.now(), token });
  return token;
}
