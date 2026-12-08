/**
 * Hourly close prices from CoinGecko OHLCV. A line, not a trading terminal.
 */
import type { Candle } from "@/lib/backer";

const TokenChart = ({ candles }: { candles: Candle[] }) => {
  if (candles.length < 2) {
    return (
      <div className="grid h-36 place-items-center rounded-2xl bg-neutral-50 text-xs text-neutral-500">
        CoinGecko has no hourly candles for this pool yet.
      </div>
    );
  }

  const closes = candles.map((candle) => candle.c);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || max || 1;
  const width = 320;
  const height = 140;
  const step = width / (closes.length - 1);
  const points = closes.map((close, index) => {
    const x = index * step;
    const y = height - ((close - min) / span) * (height - 12) - 6;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = points.join(" ");
  const fill = `0,${height} ${line} ${width},${height}`;
  const up = closes[closes.length - 1] >= closes[0];
  const stroke = up ? "hsl(152 62% 36%)" : "hsl(0 72% 48%)";

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full" role="img" aria-label="Token price, last 48 hours">
      <polygon points={fill} fill={stroke} opacity="0.12" />
      <polyline points={line} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
};

export default TokenChart;
