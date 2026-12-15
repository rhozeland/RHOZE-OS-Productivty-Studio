import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COINGECKO_API,
  DATA_UNAVAILABLE,
  GECKOTERMINAL_API,
  KNOWN_MINTS,
  LIQUIDITY_HEALTHY_RESERVE_USD,
  RATE_SOURCE_LABEL,
  cadToSol,
  fetchSolCadQuote,
  fetchTokenProof,
  liquidityStatus,
  publicSymbol,
  splitShare,
} from "@/lib/coingecko";

const RHOZE = KNOWN_MINTS.rhoze;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CoinGecko client", () => {
  it("reads the CAD price of SOL and the timestamp CoinGecko sent", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe(`${COINGECKO_API}/simple/price?ids=solana&vs_currencies=cad&include_last_updated_at=true`);
      expect(new Headers(init?.headers).get("x-cg-demo-api-key")).toBeNull();
      return jsonResponse({ solana: { cad: 79.71, last_updated_at: 1_797_348_395 } });
    });
    const quote = await fetchSolCadQuote({ fetchImpl: fetchImpl as typeof fetch, apiKey: null });
    expect(quote).toEqual({
      solCad: 79.71,
      quotedAt: new Date(1_797_348_395 * 1000).toISOString(),
      source: "coingecko",
    });
    expect(cadToSol(100, quote!.solCad)).toBeCloseTo(100 / 79.71, 8);
  });

  it("sends the demo key header only when a key is set", async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ solana: { cad: 80, last_updated_at: 10 } }),
    );
    await fetchSolCadQuote({ fetchImpl: fetchImpl as typeof fetch, apiKey: "demo-key" });
    const init = fetchImpl.mock.calls[0][1] as RequestInit;
    expect(new Headers(init.headers).get("x-cg-demo-api-key")).toBe("demo-key");
  });

  it("returns null instead of a made-up rate when the price call fails", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ status: { error_code: 429 } }, 429));
    expect(await fetchSolCadQuote({ fetchImpl: fetchImpl as typeof fetch, apiKey: null })).toBeNull();
    expect(cadToSol(50, 0)).toBeNull();
  });

  it("returns null when the network throws", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await fetchSolCadQuote({ fetchImpl: fetchImpl as typeof fetch, apiKey: null })).toBeNull();
  });

  it("reads token price, reserve, volume, and pools from GeckoTerminal when no key is set", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      expect(String(url).startsWith(GECKOTERMINAL_API)).toBe(true);
      expect(String(url).includes(COINGECKO_API)).toBe(false);
      if (String(url).includes("/pools")) {
        return jsonResponse({
          data: [
            {
              attributes: {
                address: "pool-a",
                name: "rhoze / SOL",
                base_token_price_usd: "0.000005194",
                reserve_in_usd: "4298.95",
                volume_usd: { h24: "0.0" },
                launchpad_details: { name: "pump.fun" },
              },
            },
            {
              attributes: {
                address: "pool-b",
                base_token_price_usd: "0.000001",
                reserve_in_usd: "20",
                volume_usd: { h24: "3" },
              },
            },
          ],
        });
      }
      return jsonResponse({
        data: {
          attributes: {
            name: "Rhoze",
            symbol: "rhoze",
            price_usd: null,
            total_reserve_in_usd: "3164.87",
            volume_usd: { h24: "0.0" },
            image_url: "https://example.test/token.png",
            launchpad_details: { name: "pump.fun" },
          },
        },
      });
    });

    const proof = await fetchTokenProof(RHOZE, { fetchImpl: fetchImpl as typeof fetch, apiKey: null });
    expect(proof).toMatchObject({
      mint: RHOZE,
      symbol: "$RHOZE",
      priceUsd: 0.000005194,
      reserveUsd: 4298.95,
      volume24hUsd: 0,
      poolCount: 2,
      liquidity: "thin",
      source: "coingecko",
    });
    expect(JSON.stringify(proof)).not.toMatch(/pump\.fun|Indoléstic|\$INDO|Jason/i);
    expect(proof?.pools[0].address).toBe("pool-a");
  });

  it("uses CoinGecko onchain when a demo key is set, and falls back if that call is refused", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).startsWith(COINGECKO_API)) return jsonResponse({ error: "no" }, 401);
      // Pool list still down, so the badge must stay unavailable rather than "none".
      if (String(url).includes("/pools")) return jsonResponse({ error: "down" }, 500);
      return jsonResponse({
        data: {
          attributes: {
            symbol: "SOLSTALGIA",
            price_usd: "0.0000022",
            volume_usd: { h24: "12.5" },
          },
        },
      });
    });
    const proof = await fetchTokenProof(KNOWN_MINTS.solstalgia, {
      fetchImpl: fetchImpl as typeof fetch,
      apiKey: "demo-key",
    });
    const urls = fetchImpl.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.startsWith(`${COINGECKO_API}/onchain/networks/solana/tokens/`))).toBe(true);
    expect(urls.some((url) => url.startsWith(GECKOTERMINAL_API))).toBe(true);
    expect(proof?.priceUsd).toBeCloseTo(0.0000022);
    expect(proof?.symbol).toBe("$SOLSTALGIA");
    expect(proof?.liquidity).toBeNull();
    expect(proof?.poolCount).toBeNull();
  });

  it("hides the Server Incognito ticker and never treats a missing body as zero liquidity", async () => {
    expect(publicSymbol("INDO", KNOWN_MINTS.serverIncognito)).toBeNull();
    expect(publicSymbol("$INDO", KNOWN_MINTS.serverIncognito)).toBeNull();
    // The Rhoze mint keeps its own label even if a feed sends a bad ticker.
    expect(publicSymbol("$INDO", KNOWN_MINTS.rhoze)).toBe("$RHOZE");
    expect(publicSymbol("rhoze", KNOWN_MINTS.rhoze)).toBe("$RHOZE");

    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes("/pools")) return jsonResponse({ nope: true }, 500);
      return jsonResponse({
        data: {
          attributes: {
            symbol: "INDO",
            name: "Indoléstic",
            image_url: "https://example.test/indo.png",
            price_usd: "0.0000014",
            volume_usd: { h24: "0" },
          },
        },
      });
    });
    const proof = await fetchTokenProof(KNOWN_MINTS.serverIncognito, {
      fetchImpl: fetchImpl as typeof fetch,
      apiKey: null,
    });
    expect(proof?.symbol).toBeNull();
    expect(proof?.priceUsd).toBeCloseTo(0.0000014);
    expect(proof?.liquidity).toBeNull();
    expect(JSON.stringify(proof)).not.toMatch(/Indoléstic|\$INDO|indo\.png|pump\.fun/i);
  });

  it("bands liquidity from the deepest pool and splits a CAD pool with the live rate", () => {
    expect(liquidityStatus(0, 50_000)).toBe("none");
    expect(liquidityStatus(2, 0)).toBe("none");
    expect(liquidityStatus(1, null)).toBeNull();
    expect(liquidityStatus(1, LIQUIDITY_HEALTHY_RESERVE_USD - 1)).toBe("thin");
    expect(liquidityStatus(3, LIQUIDITY_HEALTHY_RESERVE_USD)).toBe("healthy");

    expect(splitShare(1000, 0, 25, 80)).toEqual({ cad: 250, sol: 250 / 80 });
    expect(splitShare(1000, 1000, 50, null)).toEqual({ cad: 450, sol: null });
    expect(splitShare(0, 0, 50, 80)).toBeNull();
  });

  it("keeps the on-screen words free of banned names and dashes", () => {
    expect(DATA_UNAVAILABLE).toBe("Data unavailable");
    expect(RATE_SOURCE_LABEL).toBe("Rate source: CoinGecko");
    expect(`${DATA_UNAVAILABLE} ${RATE_SOURCE_LABEL}`).not.toMatch(/—|–|Jason|Pump\.fun|Indoléstic|\$INDO/);
  });
});
