/**
 * Live price and liquidity for a tokenized project.
 * Figures come from CoinGecko. If a read fails, the screen says so.
 * Candles use the deepest pool returned with that read. No saved snapshot numbers.
 */
import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LiquidityCheckBadge, formatTokenUsd } from "@/components/trust/LiveRate";
import { useTokenProof } from "@/hooks/useCoinGecko";
import { DATA_UNAVAILABLE, RATE_SOURCE_LABEL } from "@/lib/coingecko";
import type { ShowcaseProject } from "@/lib/rhozeland-projects";
import { usd } from "@/lib/rhozeland-projects";

type Point = { label: string; price: number };

async function loadCandles(pool: string): Promise<Point[] | null> {
  const response = await fetch(
    `https://api.geckoterminal.com/api/v2/networks/solana/pools/${pool}/ohlcv/day?aggregate=1&limit=90&currency=usd`,
  );
  if (!response.ok) return null;
  const json = await response.json();
  const list = json?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list) || list.length === 0) return null;
  return list
    .map((row: number[]) => {
      const [time, , , , close] = row;
      const price = Number(close);
      if (!Number.isFinite(price) || price <= 0) return null;
      const label = new Date(time * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { label, price };
    })
    .filter(Boolean)
    .reverse() as Point[];
}

export function TokenChart({ project }: { project: ShowcaseProject }) {
  const proof = useTokenProof(project.hasToken ? project.mint : null);
  const pool = proof.data?.pools[0]?.address ?? null;
  const [points, setPoints] = useState<Point[]>([]);

  useEffect(() => {
    if (!pool) {
      setPoints([]);
      return;
    }
    let cancel = false;
    // Candles follow the deepest live pool, not a saved snapshot address.
    loadCandles(pool)
      .then((candles) => {
        if (cancel) return;
        setPoints(candles && candles.length >= 2 ? candles : []);
      })
      .catch(() => {
        if (!cancel) setPoints([]);
      });
    return () => {
      cancel = true;
    };
  }, [pool]);

  const price = proof.data?.priceUsd ?? null;

  return (
    <section className="rounded-3xl border border-border bg-white/80 p-4 sm:p-6" aria-label="Price chart">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            {points.length > 1 ? "Daily closes" : "Live price"}
          </p>
          <p className="mt-1 text-2xl font-medium tabular-nums text-[#231F20]">
            {proof.isPending ? "Checking CoinGecko." : formatTokenUsd(price)}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">{project.graduated ? "Graduated Solana pool" : "Solana pool"}</p>
      </div>
      <div className="mt-4 h-52 w-full min-w-0">
        {points.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis hide domain={["auto", "auto"]} />
              <Tooltip formatter={(value: number) => usd(value)} />
              <Area type="monotone" dataKey="price" stroke="#231F20" fill="#7CD5F055" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground">{proof.isPending ? "Checking CoinGecko." : DATA_UNAVAILABLE}</p>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{RATE_SOURCE_LABEL}</p>
    </section>
  );
}

export function TokenMetrics({ project }: { project: ShowcaseProject }) {
  const proof = useTokenProof(project.hasToken ? project.mint : null);
  const data = proof.data;
  const rows = [
    ["Price", proof.isPending ? "Checking CoinGecko." : formatTokenUsd(data?.priceUsd)],
    ["Liquidity", proof.isPending ? "Checking CoinGecko." : formatTokenUsd(data?.reserveUsd)],
    ["24h volume", proof.isPending ? "Checking CoinGecko." : formatTokenUsd(data?.volume24hUsd)],
    ["Pools", proof.isPending ? "Checking CoinGecko." : data?.poolCount == null ? DATA_UNAVAILABLE : String(data.poolCount)],
  ];
  return (
    <div className="mt-4">
      {proof.isPending ? (
        <p className="text-sm text-muted-foreground">Checking CoinGecko.</p>
      ) : (
        <LiquidityCheckBadge status={data?.liquidity ?? null} />
      )}
      {data?.symbol && <p className="mt-3 text-sm text-[#231F20]">{data.symbol}</p>}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-[#F4F6F7] px-3 py-3">
            <dt className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums text-[#231F20]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
