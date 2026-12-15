/**
 * Live CAD to SOL line and the liquidity badge.
 * Missing reads say "Data unavailable". They never fill in a sample number.
 */
import { formatCad, formatSol, formatUsd } from "@/lib/backer-format";
import {
  DATA_UNAVAILABLE,
  RATE_SOURCE_LABEL,
  cadToSol,
  type LiquidityStatus,
  type SolCadQuote,
} from "@/lib/coingecko";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import { useSolCadQuote } from "@/hooks/useCoinGecko";

export function formatRateTime(iso: string | null): string {
  if (!iso) return DATA_UNAVAILABLE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return DATA_UNAVAILABLE;
  return date.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
}

export function formatTokenUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return DATA_UNAVAILABLE;
  if (value === 0) return "$0.00";
  if (Math.abs(value) < 0.01) {
    return `$${value.toLocaleString("en-US", { maximumSignificantDigits: 4 })}`;
  }
  return formatUsd(value);
}

/** SOL equivalent of a CAD amount, using the shared one-minute quote. */
export function CadSolLine({ amountCad }: { amountCad: number }) {
  const quote = useSolCadQuote();
  if (quote.isPending) {
    return <p className="text-xs text-muted-foreground">Checking the live SOL rate.</p>;
  }
  return <CadSolText amountCad={amountCad} quote={quote.data ?? null} />;
}

export function CadSolText({ amountCad, quote }: { amountCad: number; quote: SolCadQuote | null }) {
  const sol = quote ? cadToSol(amountCad, quote.solCad) : null;
  if (sol == null || !quote) {
    return <p className="text-xs text-muted-foreground">{DATA_UNAVAILABLE}. {RATE_SOURCE_LABEL}</p>;
  }
  return (
    <div className="space-y-1">
      <p className="text-xs tabular-nums text-muted-foreground">
        About {formatSol(sol)} at {formatCad(quote.solCad)} per SOL. {RATE_SOURCE_LABEL}
      </p>
      <CoinGeckoCredit />
    </div>
  );
}

const BAND_LABEL: Record<LiquidityStatus, string> = {
  healthy: "Healthy",
  thin: "Thin",
  none: "None",
};

/** healthy / thin / none. A missing check stays blank of any invented band. */
export function LiquidityCheckBadge({ status }: { status: LiquidityStatus | null | undefined }) {
  const label = status ? BAND_LABEL[status] : DATA_UNAVAILABLE;
  return (
    <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#231F20]/15 bg-white/70 px-4 text-xs font-medium text-[#231F20]">
      Liquidity check: {label}
      <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2">Data by CoinGecko</a>
    </span>
  );
}
