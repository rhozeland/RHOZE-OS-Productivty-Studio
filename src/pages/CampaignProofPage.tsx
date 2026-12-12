/**
 * One page per verified Rhozeland campaign.
 * $RHOZE shows the livestream context, the live price when a feed returns one,
 * and a backing control. Nothing here invents a viewer count or a candle.
 */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { findInitiative } from "@/lib/rhoze-catalog";
import { formatRhozeUsd, useRhozeMarketPrice } from "@/hooks/useRhozeMarketPrice";
import { ProgressPill, SpringStepper } from "@/components/motion/Tactile";

const RHOZE_MINT = "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump";

type MarketActivity = { change24h: number | null; volume24h: number | null };

const EMPTY_ACTIVITY: MarketActivity = { change24h: null, volume24h: null };

function finiteOrNull(value: unknown): number | null {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return number;
}

/** Pick the busiest pair and keep only numbers the feed actually sent. */
function readDexActivity(json: { pairs?: { priceChange?: { h24?: number }; volume?: { h24?: number }; liquidity?: { usd?: number } }[] }): MarketActivity {
  const pairs = Array.isArray(json?.pairs) ? json.pairs : [];
  const best = [...pairs].sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
  return {
    change24h: finiteOrNull(best?.priceChange?.h24),
    volume24h: finiteOrNull(best?.volume?.h24),
  };
}

function useRhozeActivity(enabled: boolean) {
  return useQuery({
    queryKey: ["rhoze-market-activity", RHOZE_MINT],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const response = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${RHOZE_MINT}`);
      if (!response.ok) return EMPTY_ACTIVITY;
      return readDexActivity(await response.json());
    },
  });
}

export default function CampaignProofPage() {
  const { id } = useParams();
  const campaign = findInitiative(id);
  const isRhoze = campaign?.id === "rhoze";
  const [backing, setBacking] = useState(25);
  const price = useRhozeMarketPrice();
  const activity = useRhozeActivity(isRhoze);

  if (!campaign) {
    return (
      <main className="mx-auto max-w-lg px-1 py-10">
        <h1 className="font-display text-3xl">That campaign is not on RhozeOS</h1>
        <Link to="/projects" className="mt-4 inline-flex min-h-11 items-center text-sm underline">
          Back to projects
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-w-0 max-w-3xl space-y-6 overflow-x-hidden pb-8">
      <img src={campaign.image} alt="" className="h-48 w-full rounded-3xl object-cover sm:h-64" />
      <header className="space-y-2">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{campaign.kicker}</p>
        <h1 className="font-display text-4xl text-[#231F20]">{campaign.title}</h1>
        <p className="max-w-xl text-sm text-muted-foreground">{campaign.summary}</p>
        <p className="text-sm font-medium">{campaign.proof}</p>
      </header>

      {isRhoze && (
        <>
          <section className="space-y-2 rounded-3xl border border-black/10 bg-white p-4">
            <h2 className="text-sm font-medium">Livestream campaign</h2>
            <p className="text-sm text-muted-foreground">
              $RHOZE is the flagship community campaign Rhozeland ran live. The room was a livestream, not a client shoot. This page does not play a recording we do not host.
            </p>
          </section>

          <section className="space-y-3 rounded-3xl border border-black/10 bg-white p-4">
            <h2 className="text-sm font-medium">Chart and activity</h2>
            <p className="font-display text-3xl text-[#231F20]">
              {price.isLoading ? "Checking the market…" : price.data && price.data.priceUsd > 0 ? formatRhozeUsd(price.data.priceUsd) : "No live print yet"}
            </p>
            <p className="text-xs text-muted-foreground">
              {price.data?.source ? `Price via ${price.data.source}.` : "Waiting on a public price feed."} Refreshes about once a minute.
            </p>
            <p className="text-sm">
              {activity.data?.change24h == null
                ? "No 24-hour change in the feed."
                : `24h change ${activity.data.change24h.toFixed(2)}%`}
              {activity.data?.volume24h != null ? ` · 24h volume $${Math.round(activity.data.volume24h).toLocaleString()}` : ""}
            </p>
          </section>

          <section className="space-y-3 rounded-3xl border border-black/10 bg-white p-4">
            <h2 className="text-sm font-medium">Back the campaign</h2>
            <p className="text-xs text-muted-foreground">DevNet test SOL. This sets your amount. It does not move funds until you settle on the Backer desk.</p>
            <SpringStepper value={backing} min={5} max={500} step={5} onChange={setBacking} label="backing amount in CAD" />
            <ProgressPill value={Math.min(100, (backing / 500) * 100)} label={`Your amount, ${backing} CAD`} />
            <Link
              to="/backer"
              className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white"
            >
              Open the Backer desk
            </Link>
          </section>
        </>
      )}

      {!isRhoze && (
        <section className="space-y-3 rounded-3xl border border-black/10 bg-white p-4">
          <h2 className="text-sm font-medium">What Rhozeland did</h2>
          <p className="text-sm text-muted-foreground">{campaign.proof} No stand-in numbers are shown here.</p>
          <Link to="/backer" className="inline-flex min-h-11 items-center text-sm underline">
            Back on the DevNet desk
          </Link>
        </section>
      )}
    </main>
  );
}
