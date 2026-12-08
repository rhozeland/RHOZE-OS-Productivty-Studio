/**
 * Pass/fail chip for a project's linked Solana mint.
 * A fail is information. The desk still lets a backer send Devnet SOL.
 */
import type { LiquidityCheck } from "@/lib/backer";
import { formatCompactUsd } from "@/lib/backer-format";

const LiquidityBadge = ({ check }: { check: LiquidityCheck }) => {
  const tone = check.pass
    ? "border-emerald-300 bg-emerald-50 text-emerald-950"
    : "border-amber-300 bg-amber-50 text-amber-950";

  return (
    <section className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          Liquidity {check.token_symbol ? `· ${check.token_symbol}` : ""}
        </h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold">
          {check.pass ? "Pass" : "Fail"}
        </span>
      </div>
      <p className="mt-2 text-sm">
        Reserve {formatCompactUsd(check.reserve_usd)} · 24h volume {formatCompactUsd(check.volume_24h_usd)}
        {" · "}
        {check.pool_count} pool{check.pool_count === 1 ? "" : "s"}
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {check.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </section>
  );
};

export default LiquidityBadge;
