/**
 * The three-way CoinGecko quote. Amounts come from the edge function,
 * which is the only place that talks to CoinGecko.
 */
import type { BackerQuote } from "@/lib/backer";
import { formatCad, formatSol, formatUsd } from "@/lib/backer-format";
import CoinGeckoCredit from "./CoinGeckoCredit";

const QuotePanel = ({ quote }: { quote: BackerQuote }) => {
  const cells = [
    { label: "CAD", value: formatCad(quote.amount_cad) },
    { label: "USD", value: formatUsd(quote.amount_usd) },
    { label: "SOL", value: formatSol(quote.amount_sol) },
  ];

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
      <p className="mt-3 text-xs text-neutral-500">
        1 SOL = {formatCad(quote.rates.sol_cad)} · {formatUsd(quote.rates.sol_usd)}
        {" · "}
        {new Date(quote.quoted_at).toLocaleString()}
        {quote.cached ? " · cached" : ""}
      </p>
      {quote.token && (
        <p className="mt-1 text-xs text-neutral-500">
          Linked token about {formatUsd(quote.token.usd)} ({formatSol(quote.token.sol)})
        </p>
      )}
      {/* Live CAD, USD, and SOL sit above this credit. */}
      <CoinGeckoCredit className="mt-3" />
    </section>
  );
};

export default QuotePanel;

