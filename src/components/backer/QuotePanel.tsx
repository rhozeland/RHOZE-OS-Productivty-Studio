/**
 * The three-way CoinGecko quote. Amounts come from the edge function,
 * which is the only place that talks to CoinGecko.
 * A value that is missing is left out, never shown as a zero.
 */
import type { BackerQuote } from "@/lib/backer";
import { formatCad, formatSol, formatUsd } from "@/lib/backer-format";
import { isFiniteNumber } from "./BackerStates";
import CoinGeckoCredit from "./CoinGeckoCredit";

const positive = (value: unknown): value is number => isFiniteNumber(value) && value > 0;

function quotedTime(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** Rate and linked-token lines. These belong in the collapsed Details row. */
export const QuoteRateLines = ({ quote }: { quote: BackerQuote }) => {
  const rates = [
    positive(quote.rates?.sol_cad) ? formatCad(quote.rates.sol_cad) : null,
    positive(quote.rates?.sol_usd) ? formatUsd(quote.rates.sol_usd) : null,
  ].filter(Boolean);
  const token = quote.token && positive(quote.token.usd) ? quote.token : null;
  if (rates.length === 0 && !token) return null;

  return (
    <div className="space-y-1 text-sm text-neutral-600">
      {rates.length > 0 && <p>1 SOL = {rates.join(" · ")}</p>}
      {token && (
        <p>
          Linked token about {formatUsd(token.usd)}
          {positive(token.sol) ? ` (${formatSol(token.sol)})` : ""}
        </p>
      )}
    </div>
  );
};

const QuotePanel = ({ quote }: { quote: BackerQuote }) => {
  const cells = [
    positive(quote.amount_cad) ? { label: "CAD", value: formatCad(quote.amount_cad) } : null,
    positive(quote.amount_usd) ? { label: "USD", value: formatUsd(quote.amount_usd) } : null,
    positive(quote.amount_sol) ? { label: "SOL", value: formatSol(quote.amount_sol) } : null,
  ].filter((cell): cell is { label: string; value: string } => cell !== null);
  if (cells.length === 0) return null;
  const time = quotedTime(quote.quoted_at);

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-950">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {cells.map((cell) => (
          <div key={cell.label} className="rounded-xl bg-neutral-50 px-3 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              {cell.label}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums">{cell.value}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {/* Live CAD, USD, and SOL sit above this credit. */}
        <CoinGeckoCredit />
        {time && <p className="text-xs text-neutral-500">Updated {time}</p>}
      </div>
    </section>
  );
};

export default QuotePanel;
