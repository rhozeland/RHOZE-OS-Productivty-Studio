/**
 * Pass/fail chip for a project's linked Solana mint.
 * A fail is information. The desk still lets a backer send Devnet SOL.
 * With no token there is nothing to say, so nothing renders.
 */
import type { LiquidityCheck } from "@/lib/backer";
import { formatCompactUsd } from "@/lib/backer-format";
import { isFiniteNumber } from "./BackerStates";
import CoinGeckoCredit from "./CoinGeckoCredit";

const LiquidityBadge = ({ check }: { check: LiquidityCheck }) => {
  if (check.pass == null) return null;

  const tone = check.pass
    ? "border-emerald-200 bg-emerald-50 text-emerald-950"
    : "border-amber-200 bg-amber-50 text-amber-950";
  const facts = [
    isFiniteNumber(check.reserve_usd) && check.reserve_usd > 0 ? `Reserve ${formatCompactUsd(check.reserve_usd)}` : null,
    isFiniteNumber(check.volume_24h_usd) && check.volume_24h_usd > 0
      ? `24h volume ${formatCompactUsd(check.volume_24h_usd)}`
      : null,
    isFiniteNumber(check.pool_count) && check.pool_count > 0
      ? `${check.pool_count} pool${check.pool_count === 1 ? "" : "s"}`
      : null,
  ].filter(Boolean);
  const reasons = (check.reasons ?? []).filter(Boolean);

  return (
    <section className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          Liquidity{check.token_symbol ? ` · ${check.token_symbol}` : ""}
        </h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold">
          {check.pass ? "Pass" : "Fail"}
        </span>
      </div>
      {facts.length > 0 && <p className="mt-2 text-sm">{facts.join(" · ")}</p>}
      {reasons.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      {/* Reserve and volume are CoinGecko pool figures. */}
      <CoinGeckoCredit className="mt-3" />
    </section>
  );
};

export default LiquidityBadge;
