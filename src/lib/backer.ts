/**
 * Rhozeland Backer types and math for the React app.
 * The functions live next to the edge functions so both sides share one formula.
 */
export {
  NO_TOKEN_LINKED,
  convertQuote,
  evaluateLiquidity,
  parsePoolList,
  paymentWithinQuote,
  quoteDriftOk,
  quoteIsFresh,
  roundFiat,
  solToLamports,
  DEFAULT_LIQUIDITY_THRESHOLDS,
  LAMPORTS_PER_SOL,
  QUOTE_MAX_AGE_MS,
  parseOhlcv,
  parseTokenSnapshot,
  parseTrades,
  pickTopPool,
  trendingScore,
  type Candle,
  type LiquidityResult,
  type LiquidityThresholds,
  type PoolDetail,
  type PoolStats,
  type QuoteCurrency,
  type QuoteInput,
  type QuoteResult,
  type Rates,
  type TokenSnapshot,
  type TokenTrade,
} from "../../supabase/functions/_shared/backer-math.ts";

/** JSON from the coingecko-quote edge function. */
export interface BackerQuote {
  input_amount: number;
  input_currency: "cad" | "usd" | "sol";
  amount_cad: number;
  amount_usd: number;
  amount_sol: number;
  lamports: number;
  rates: { sol_cad: number; sol_usd: number };
  quoted_at: string;
  cached: boolean;
  source: "coingecko";
  token: { mint: string; usd: number; sol: number; cached: boolean } | null;
}

/** JSON from the liquidity-check edge function. */
export interface LiquidityCheck {
  mint?: string;
  /** null means the project has no token. That is not a failed check. */
  pass: boolean | null;
  reason?: string;
  reserve_usd?: number;
  volume_24h_usd?: number;
  pool_count?: number;
  reasons?: string[];
  thresholds?: { min_reserve_usd: number; min_volume_24h_usd: number };
  token_symbol?: string | null;
  quoted_at?: string;
  cached?: boolean;
  source?: "coingecko";
}

export type BackerCurrency = "cad" | "usd" | "sol";

/** JSON from the token-dashboard edge function. Read-only market context. */
export interface TokenDashboard {
  mint: string;
  name: string | null;
  symbol: string | null;
  image_url: string | null;
  price_usd: number | null;
  price_cad: number | null;
  volume_24h_usd: number | null;
  reserve_usd: number | null;
  fdv_usd: number | null;
  market_cap_usd: number | null;
  gt_score: number | null;
  /** False when the top pool has no volume and no trades. */
  trading: boolean;
  pool: {
    address: string;
    name: string | null;
    reserve_usd: number;
    volume_24h_usd: number;
    created_at: string | null;
  } | null;
  ohlcv: { t: number; o: number; h: number; l: number; c: number; v: number }[];
  trades: { time: string; kind: string; volume_usd: number; tx: string | null }[];
  liquidity: {
    pass: boolean;
    reserve_usd: number;
    volume_24h_usd: number;
    pool_count: number;
    reasons: string[];
    token_symbol: string | null;
  };
  quoted_at: string;
  cached: boolean;
  source: "coingecko";
}

export interface BackerFeedProject {
  id: string;
  title: string;
  description: string | null;
  pitch_ask_cad: number | null;
  pitch_media_url: string | null;
  cover_image_url: string | null;
  linked_token_mint: string | null;
  linked_token_ticker: string | null;
  backer_tokenized: boolean;
  devnet_treasury: string | null;
  view_count: number;
  backing_count: number;
  backed_sol: number;
  trending_score: number;
}

