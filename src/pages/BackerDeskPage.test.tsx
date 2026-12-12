/**
 * Renders the Rhozeland Backer desk with the network swapped out,
 * so the quote panel, disclaimer, and Devnet button can be checked
 * without CoinGecko or a wallet.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BackerQuote, LiquidityCheck } from "@/lib/backer";

const quote: BackerQuote = {
  input_amount: 25,
  input_currency: "cad",
  amount_cad: 25,
  amount_usd: 18,
  amount_sol: 0.14,
  lamports: 140_000_000,
  rates: { sol_cad: 180, sol_usd: 130 },
  quoted_at: "2026-12-08T16:00:00.000Z",
  cached: false,
  source: "coingecko",
  token: null,
};

const liquidity: LiquidityCheck = {
  mint: "MintAddress11111111111111111111111111111111",
  pass: false,
  reserve_usd: 100,
  volume_24h_usd: 10,
  pool_count: 1,
  reasons: ["Reserve is below the minimum of 1000 USD."],
  thresholds: { min_reserve_usd: 1000, min_volume_24h_usd: 250 },
  token_symbol: "DEMO",
  quoted_at: "2026-12-08T16:00:00.000Z",
  cached: false,
  source: "coingecko",
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "backer-1" } }),
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({ connected: true, publicKey: { toBase58: () => "Wallet" }, sendTransaction: vi.fn() }),
}));

vi.mock("@solana/wallet-adapter-react-ui", () => ({
  useWalletModal: () => ({ setVisible: vi.fn() }),
}));

vi.mock("@/lib/backer-api", () => ({
  invokeEdge: vi.fn(async (name: string) => {
    if (name === "coingecko-quote") return quote;
    if (name === "liquidity-check") return liquidity;
    throw new Error(`unexpected function ${name}`);
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async (fn: string) => {
      if (fn === "backer_trending_feed") {
        return {
          data: [
            {
              id: "project-1",
              title: "Server Incognito",
              description: "A short record.",
              pitch_ask_cad: 2500,
              pitch_media_url: null,
              cover_image_url: null,
              linked_token_mint: "MintAddress11111111111111111111111111111111",
              linked_token_ticker: "NIGHT",
              backer_tokenized: false,
              devnet_treasury: "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr",
              view_count: 4,
              backing_count: 1,
              backed_sol: 0.2,
              trending_score: 9,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    },
    from: (table: string) => {
      if (table === "projects") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "project-1",
                  title: "Server Incognito",
                  description: "A short record.",
                  user_id: "owner-1",
                  linked_token_mint: "MintAddress11111111111111111111111111111111",
                  linked_token_ticker: "NIGHT",
                  linked_token_name: "Night",
                  devnet_treasury: "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr",
                  is_public: true,
                },
                error: null,
              }),
              order: () => ({
                limit: async () => ({
                  data: [
                    {
                      id: "project-1",
                      title: "Server Incognito",
                      description: "A short record.",
                      linked_token_ticker: "NIGHT",
                      linked_token_mint: "MintAddress11111111111111111111111111111111",
                      devnet_treasury: "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr",
                      cover_color: "#111111",
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: async () => ({ data: [], error: null }),
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      };
    },
  },
}));

import BackerDeskPage from "./BackerDeskPage";

const renderAt = (path: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/backer" element={<BackerDeskPage />} />
          <Route path="/backer/:projectId" element={<BackerDeskPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe("Rhozeland Backer page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lets a backer pick a public project", async () => {
    renderAt("/backer");
    expect(await screen.findByRole("heading", { name: "Rhozeland Backer" })).toBeInTheDocument();
    expect(screen.getByText("Test network. No real funds. Not an investment.")).toBeInTheDocument();
    expect(await screen.findByText("Server Incognito")).toBeInTheDocument();
  });

  it("shows the CoinGecko quote, a liquidity fail, and the Devnet settle button", async () => {
    renderAt("/backer/project-1");
    // Quote and liquidity each carry the CoinGecko credit.
    const credits = await screen.findAllByRole("link", { name: "Price data by CoinGecko" });
    expect(credits.length).toBeGreaterThan(0);
    expect(credits[0]).toHaveAttribute("href", "https://www.coingecko.com/");
    expect(screen.getAllByText("CAD").length).toBeGreaterThan(0);
    expect(screen.getAllByText("USD").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SOL").length).toBeGreaterThan(0);
    expect(screen.getByText("Fail")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Settle on DevNet" })).toBeInTheDocument();
    expect(screen.getByText("Test network. No real funds. Not an investment.")).toBeInTheDocument();
    expect(screen.getByText(/Devnet treasury/)).toBeInTheDocument();
  });
});
