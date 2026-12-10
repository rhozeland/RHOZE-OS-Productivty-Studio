/**
 * Pins the words a backer must see: the three currencies, the CoinGecko
 * credit, the Devnet warning, and the liquidity pass/fail.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BackerQuote, LiquidityCheck } from "@/lib/backer";
import { formatCad, formatSol, formatUsd } from "@/lib/backer-format";
import BackerDisclaimer, { BACKER_DISCLAIMER } from "./BackerDisclaimer";
import LiquidityBadge from "./LiquidityBadge";
import QuotePanel from "./QuotePanel";

const quote: BackerQuote = {
  input_amount: 100,
  input_currency: "cad",
  amount_cad: 100,
  amount_usd: 75,
  amount_sol: 0.5,
  lamports: 500_000_000,
  rates: { sol_cad: 200, sol_usd: 150 },
  quoted_at: "2026-12-08T15:00:00.000Z",
  cached: false,
  source: "coingecko",
  token: null,
};

const liquidity: LiquidityCheck = {
  mint: "MintAddress11111111111111111111111111111111",
  pass: true,
  reserve_usd: 5000,
  volume_24h_usd: 800,
  pool_count: 1,
  reasons: ["The deepest pool clears the reserve and 24h volume minimums."],
  thresholds: { min_reserve_usd: 1000, min_volume_24h_usd: 250 },
  token_symbol: "DEMO",
  quoted_at: "2026-12-08T15:00:00.000Z",
  cached: false,
  source: "coingecko",
};

describe("Rhozeland Backer quote panel", () => {
  it("shows CAD, USD, SOL, and the CoinGecko credit", () => {
    render(<QuotePanel quote={quote} />);
    expect(screen.getByText("CAD")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
    expect(screen.getByText("SOL")).toBeInTheDocument();
    expect(screen.getByText(formatCad(100))).toBeInTheDocument();
    expect(screen.getByText(formatUsd(75))).toBeInTheDocument();
    expect(screen.getByText(formatSol(0.5))).toBeInTheDocument();
    const credit = screen.getByRole("link", { name: "Price data by CoinGecko" });
    expect(credit).toHaveAttribute("href", "https://www.coingecko.com/");
  });

  it("prints the test-network warning in full", () => {
    render(<BackerDisclaimer />);
    expect(screen.getByText(BACKER_DISCLAIMER)).toBeInTheDocument();
    expect(BACKER_DISCLAIMER).toBe("Test network. No real funds. Not an investment.");
  });

  it("shows a pass badge with reserve and 24h volume", () => {
    render(<LiquidityBadge check={liquidity} />);
    expect(screen.getByText("Pass")).toBeInTheDocument();
    expect(screen.getByText(/Reserve \$5,000/)).toBeInTheDocument();
    expect(screen.getByText(/24h volume \$800/)).toBeInTheDocument();
    expect(screen.getByText(/DEMO/)).toBeInTheDocument();
  });
});
