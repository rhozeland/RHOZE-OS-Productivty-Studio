/**
 * Price chart for a tokenized project.
 * Live daily candles come from GeckoTerminal when the browser can reach them.
 * Otherwise the chart is the verified snapshot only: peak and latest price,
 * labeled with the last trade date. No invented 24h tape.
 */
import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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

function snapshot(project: ShowcaseProject): Point[] {
  const points: Point[] = [];
  if (project.peakMarketCapUsd && project.priceUsd && project.marketCapUsd) {
    const peakPrice = project.priceUsd * (project.peakMarketCapUsd / project.marketCapUsd);
    if (Number.isFinite(peakPrice) && peakPrice > 0) points.push({ label: "Peak", price: peakPrice });
  }
  if (project.priceUsd && project.priceUsd > 0) {
    points.push({ label: project.lastTrade ? "Last trade" : "Latest", price: project.priceUsd });
  }
  return points;
}

export function TokenChart({ project }: { project: ShowcaseProject }) {
  const [points, setPoints] = useState<Point[]>(() => snapshot(project));
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!project.pool) return;
    let cancel = false;
    loadCandles(project.pool)
      .then((candles) => {
        if (cancel || !candles || candles.length < 2) return;
        setPoints(candles);
        setLive(true);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [project.pool]);

  return (
    <section className="rounded-3xl border border-border bg-white/80 p-4 sm:p-6" aria-label="Price chart">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            {live ? "Daily closes · GeckoTerminal" : "Verified snapshot"}
          </p>
          <p className="mt-1 text-2xl font-medium tabular-nums text-[#231F20]">{usd(project.priceUsd)}</p>
        </div>
        <p className="text-sm text-muted-foreground">{project.graduated ? "Graduated Solana pool" : "Bonding curve"}</p>
      </div>
      <div className="mt-4 h-52 w-full min-w-0">
        {points.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis hide domain={["auto", "auto"]} />
              <Tooltip formatter={(value: number) => usd(value)} />
              <Area type="monotone" dataKey="price" stroke="#231F20" fill="#7CD5F055" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-muted-foreground">No price points in the verified snapshot.</p>
        )}
      </div>
      {!live && project.lastTrade && (
        <p className="mt-2 text-xs text-muted-foreground">Last trade {project.lastTrade}. 24h volume {usd(project.volume24hUsd)}.</p>
      )}
    </section>
  );
}

export function TokenMetrics({ project }: { project: ShowcaseProject }) {
  const rows = [
    ["Price", usd(project.priceUsd)],
    ["Market cap", usd(project.marketCapUsd)],
    ["Peak market cap", usd(project.peakMarketCapUsd)],
    ["Holders", project.holders == null ? "—" : String(project.holders)],
    ["Curve", project.curvePct == null ? "—" : `${project.curvePct}%`],
    ["24h volume", usd(project.volume24hUsd)],
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label} className="rounded-2xl bg-[#F4F6F7] px-3 py-3">
          <dt className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-sm font-medium tabular-nums text-[#231F20]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
