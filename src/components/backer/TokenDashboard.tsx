/**
 * Read-only market card for a linked mint. CoinGecko supplies the numbers.
 * Nothing on this card buys or sells the token.
 */
import type { TokenDashboard as Dash } from "@/lib/backer";
import { formatCad, formatCompactUsd, formatUsd } from "@/lib/backer-format";
import { isFiniteNumber } from "./BackerStates";
import CoinGeckoCredit from "./CoinGeckoCredit";
import LiquidityBadge from "./LiquidityBadge";
import TokenChart from "./TokenChart";

function priceLabel(value: number | null, format: (n: number) => string): string | null {
  if (!isFiniteNumber(value) || value <= 0) return null;
  if (value > 0 && value < 0.01) return `$${value.toExponential(2)}`;
  return format(value);
}

/** A stat with no value is left out instead of showing a dash or a zero. */
const Stat = ({ label, value }: { label: string; value: string | null }) => value == null ? null : (
  <div className="backer-card rounded-2xl bg-neutral-50 px-3 py-3">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{label}</div>
    <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
  </div>
);

const TokenDashboard = ({
  dash,
  backed,
}: {
  dash: Dash;
  backed: { count: number; sol: number; cad: number };
}) => {
  const symbol = dash.symbol ? `$${dash.symbol}` : "Token";
  const compact = (value: number | null) =>
    isFiniteNumber(value) && value > 0 ? formatCompactUsd(value) : null;
  const trades = (dash.trades ?? []).filter((trade) => isFiniteNumber(trade.volume_usd) && trade.volume_usd > 0);

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        {dash.image_url ? (
          <img src={dash.image_url} alt="" className="h-12 w-12 rounded-2xl object-cover" />
        ) : (
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-neutral-100 text-xs font-semibold">
            {symbol.slice(0, 4)}
          </div>
        )}
        <div>
          <h3 className="text-base font-semibold">{dash.name ?? symbol}</h3>
          <CoinGeckoCredit />
        </div>
      </div>

      <div className="rounded-3xl border border-neutral-200 bg-white p-3">
        <TokenChart candles={dash.ohlcv ?? []} />
        <p className="px-1 pb-1 text-[11px] text-neutral-500">Hourly close, top pool. Not a Devnet backing.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Price CAD" value={priceLabel(dash.price_cad, formatCad)} />
        <Stat label="Price USD" value={priceLabel(dash.price_usd, formatUsd)} />
        <Stat label="24h volume" value={dash.trading ? compact(dash.volume_24h_usd) : null} />
        <Stat label="Liquidity" value={compact(dash.reserve_usd)} />
        <Stat label="FDV" value={compact(dash.fdv_usd)} />
        <Stat label="Market cap" value={compact(dash.market_cap_usd)} />
        <Stat label="GT score" value={isFiniteNumber(dash.gt_score) ? String(dash.gt_score) : null} />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {dash.pool && (
          <div className="backer-card rounded-2xl border border-neutral-200 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Top pool</div>
            {dash.pool.name && <p className="mt-1 text-sm font-medium">{dash.pool.name}</p>}
            {dash.pool.created_at && !Number.isNaN(new Date(dash.pool.created_at).getTime()) && (
              <p className="mt-1 text-xs text-neutral-500">Opened {new Date(dash.pool.created_at).toLocaleDateString()}</p>
            )}
            {dash.pool.address && (
              <p className="mt-1 break-all tabular-nums text-[11px] text-neutral-500">{dash.pool.address}</p>
            )}
          </div>
        )}
        <div className="backer-card rounded-2xl border border-neutral-200 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Backed on Devnet</div>
          {backed.count > 0 ? (
            <>
              <p className="mt-1 text-sm font-semibold tabular-nums">
                {backed.count} backing{backed.count === 1 ? "" : "s"}
                {isFiniteNumber(backed.sol) && backed.sol > 0
                  ? ` · ${backed.sol.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL`
                  : ""}
              </p>
              <p className="text-xs text-neutral-500">
                {isFiniteNumber(backed.cad) && backed.cad > 0 ? `${formatCad(backed.cad)} verified · ` : ""}test network
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-neutral-600">No backings yet.</p>
          )}
        </div>
      </div>

      <LiquidityBadge
        check={{
          mint: dash.mint,
          pass: dash.liquidity.pass,
          reserve_usd: dash.liquidity.reserve_usd,
          volume_24h_usd: dash.liquidity.volume_24h_usd,
          pool_count: dash.liquidity.pool_count,
          reasons: dash.liquidity.reasons,
          thresholds: { min_reserve_usd: 1000, min_volume_24h_usd: 250 },
          token_symbol: dash.liquidity.token_symbol,
          quoted_at: dash.quoted_at,
          cached: dash.cached,
          source: "coingecko",
        }}
      />

      {trades.length > 0 && (
        <div className="rounded-2xl border border-neutral-200 p-3">
          <h4 className="text-sm font-semibold">Recent market trades</h4>
          <ul className="mt-2 space-y-2">
            {trades.map((trade) => (
              <li key={`${trade.time}-${trade.tx ?? trade.volume_usd}`} className="flex items-center justify-between text-sm">
                <span className="capitalize">{trade.kind}</span>
                <span className="tabular-nums text-neutral-600">{formatCompactUsd(trade.volume_usd)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export default TokenDashboard;

