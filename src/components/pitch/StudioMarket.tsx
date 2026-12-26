/**
 * Hackathon token desk. Public pitches stay in CAD. These numbers live here only.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { STUDIO_TOKENS, loadStudioToken, money, type StudioToken } from "@/lib/studio-market";

export function StudioMarket({ slug }: { slug: string }) {
  // A pitch with no studio token (Cozal) must not borrow another coin or print $0.
  const mine = STUDIO_TOKENS.find((item) => item.slug === slug);
  const token = useQuery({
    queryKey: ["studio-token", mine?.mint],
    queryFn: () => loadStudioToken(mine!),
    enabled: !!mine,
    retry: 4,
  });
  const all = useQuery({
    queryKey: ["studio-compare"],
    queryFn: () => Promise.all(STUDIO_TOKENS.map((item) => loadStudioToken(item))),
    enabled: !!mine,
    retry: 4,
  });
  if (!mine) return null;
  return (
    <div className="space-y-6">
      <TokenCard token={token.data} pending={token.isPending} title={mine.label} />
      <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
        <h2 className="font-display text-2xl">Token compare</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(all.data ?? STUDIO_TOKENS.map((item) => ({ mint: item.mint, label: item.label, priceUsd: null, marketCapUsd: null, fdvUsd: null, volume24hUsd: null, liquidityUsd: null, holders: null, candles: [] }))).map((item) => (
            <article key={item.mint} className="rounded-2xl bg-[#F4F6F7] p-4">
              <p className="font-medium">{item.label}</p>
              <p className="mt-2 font-display text-2xl tabular-nums">{all.isPending ? "Checking." : money(item.priceUsd)}</p>
              <p className="mt-1 text-xs text-[#231F20]/50">{item.capIsFdv ? "FDV" : "Market"} {money(item.capIsFdv ? item.fdvUsd : item.marketCapUsd)}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 text-xs text-[#231F20]/45"><a className="underline underline-offset-4" href="https://www.coingecko.com/" target="_blank" rel="noreferrer">Data by CoinGecko</a></p>
      </section>
    </div>
  );
}

// The second figure is market cap. If CoinGecko leaves that empty, the number is FDV and the note says so.
function marketCapValue(token?: StudioToken): number | null {
  if (!token) return null;
  if (token.marketCapUsd != null) return token.marketCapUsd;
  return token.fdvUsd;
}

function marketCapNote(token?: StudioToken): string {
  if (!token) return "";
  if (token.marketCapUsd != null) return "";
  if (token.fdvUsd == null) return "";
  return "Market cap was not in this feed, so that figure is the FDV.";
}

function shown(pending: boolean, value: number | null): string {
  if (pending) return "Checking.";
  return money(value);
}

function holderLine(pending: boolean, holders: number | null | undefined): string {
  if (pending) return "Checking.";
  if (holders == null) return "";
  return holders.toLocaleString("en-CA");
}

function windowCandles(token: StudioToken | undefined, week: boolean) {
  const candles = token?.candles ?? [];
  if (week) return candles.slice(-168);
  return candles.slice(-24);
}

function TokenCard({ token, pending, title }: { token?: StudioToken; pending: boolean; title: string }) {
  const [week, setWeek] = useState(false);
  const line = windowCandles(token, week);
  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Token</p>
      <h2 className="mt-2 font-display text-3xl">{title}</h2>
      <p className="mt-3 font-display text-4xl tabular-nums">{shown(pending, token?.priceUsd ?? null)}</p>
      <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
        <Stat label="FDV" value={shown(pending, token?.fdvUsd ?? null)} />
        <Stat label="Market cap" value={shown(pending, marketCapValue(token))} />
        <Stat label="24h volume" value={shown(pending, token?.volume24hUsd ?? null)} />
        <Stat label="Liquidity" value={shown(pending, token?.liquidityUsd ?? null)} />
        <Stat label="Holders" value={holderLine(pending, token?.holders)} />
      </dl>
      {marketCapNote(token) ? <p className="mt-3 text-xs text-[#231F20]/50">{marketCapNote(token)}</p> : null}
      <div className="mt-6 flex gap-2">
        <button type="button" onClick={() => setWeek(false)} className={`rounded-full px-3 py-1 text-xs ${week ? "bg-[#F4F6F7]" : "bg-[#231F20] text-white"}`}>24h</button>
        <button type="button" onClick={() => setWeek(true)} className={`rounded-full px-3 py-1 text-xs ${week ? "bg-[#231F20] text-white" : "bg-[#F4F6F7]"}`}>7d</button>
      </div>
      <Sparkline candles={line} />
      <p className="mt-4 text-xs text-[#231F20]/45">{week ? "7 day" : "24 hour"} price. <a className="underline underline-offset-4" href="https://www.coingecko.com/" target="_blank" rel="noreferrer">Data by CoinGecko</a></p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-[11px] uppercase tracking-[0.14em] text-[#231F20]/45">{label}</dt><dd className="mt-1 tabular-nums">{value}</dd></div>;
}

function Sparkline({ candles }: { candles: { c: number }[] }) {
  const last = candles.slice(-24);
  if (last.length < 2) return <p className="mt-6 text-sm font-light text-[#231F20]/50">Chart not available.</p>;
  const values = last.map((item) => item.c);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 280},${40 - ((value - min) / span) * 32}`).join(" ");
  return <svg viewBox="0 0 280 44" className="mt-6 h-16 w-full" role="img" aria-label="Price over the last day"><polyline fill="none" stroke="#231F20" strokeWidth="2" points={points} /></svg>;
}
