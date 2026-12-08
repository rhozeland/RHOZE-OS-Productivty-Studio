/**
 * Locks the Rhozeland Backer math: fiat to SOL, lamports, quote age,
 * payment tolerance, and the liquidity pass/fail reasons.
 */
import { describe, expect, it } from "vitest";
import {
  NO_TOKEN_LINKED,
  convertQuote,
  evaluateLiquidity,
  parseOhlcv,
  parsePoolList,
  parseTokenSnapshot,
  parseTrades,
  paymentWithinQuote,
  pickTopPool,
  quoteDriftOk,
  quoteIsFresh,
  trendingScore,
  QUOTE_MAX_AGE_MS,
} from "@/lib/backer";

const rates = { solCad: 200, solUsd: 150 };

describe("no token", () => {
  it("returns the empty liquidity result instead of a failure", () => {
    expect(NO_TOKEN_LINKED).toEqual({ pass: null, reason: "No token linked" });
  });
});

describe("convertQuote", () => {
  it("turns CAD into USD and SOL with the CoinGecko rates", () => {
    const quote = convertQuote({ amount: 100, currency: "cad" }, rates);
    expect(quote.amountCad).toBe(100);
    expect(quote.amountUsd).toBe(75);
    expect(quote.amountSol).toBe(0.5);
    expect(quote.lamports).toBe(500_000_000);
    expect(quote.inputCurrency).toBe("cad");
  });

  it("turns USD into CAD and SOL", () => {
    const quote = convertQuote({ amount: 150, currency: "USD" }, rates);
    expect(quote.amountUsd).toBe(150);
    expect(quote.amountCad).toBe(200);
    expect(quote.amountSol).toBe(1);
    expect(quote.lamports).toBe(1_000_000_000);
  });

  it("turns SOL into CAD and USD", () => {
    const quote = convertQuote({ amount: 2, currency: "sol" }, rates);
    expect(quote.amountSol).toBe(2);
    expect(quote.amountCad).toBe(400);
    expect(quote.amountUsd).toBe(300);
    expect(quote.lamports).toBe(2_000_000_000);
  });

  it("rounds a repeating SOL amount to the nearest lamport", () => {
    const quote = convertQuote({ amount: 1, currency: "cad" }, { solCad: 3, solUsd: 2 });
    expect(quote.lamports).toBe(333_333_333);
    expect(quote.amountSol).toBeCloseTo(0.333333333, 9);
  });

  it("rounds 0.1 SOL to exactly 100000000 lamports", () => {
    const quote = convertQuote({ amount: 0.1, currency: "sol" }, rates);
    expect(quote.lamports).toBe(100_000_000);
  });

  it("rejects empty, zero, negative, and non-numeric amounts", () => {
    expect(() => convertQuote({ amount: 0, currency: "cad" }, rates)).toThrow(/greater than zero/);
    expect(() => convertQuote({ amount: -5, currency: "usd" }, rates)).toThrow(/greater than zero/);
    expect(() => convertQuote({ amount: Number.NaN, currency: "sol" }, rates)).toThrow(/greater than zero/);
  });

  it("rejects a currency that is not CAD, USD, or SOL", () => {
    expect(() => convertQuote({ amount: 10, currency: "eur" }, rates)).toThrow(/Currency/);
  });

  it("rejects a zero or negative SOL rate", () => {
    expect(() => convertQuote({ amount: 10, currency: "cad" }, { solCad: 0, solUsd: 150 })).toThrow(/rates/i);
    expect(() => convertQuote({ amount: 10, currency: "cad" }, { solCad: 200, solUsd: -1 })).toThrow(/rates/i);
  });

  it("rejects an amount too small to become one lamport", () => {
    expect(() => convertQuote({ amount: 0.0000000000001, currency: "cad" }, rates)).toThrow(/too small/);
  });

  it("rejects an amount that would settle a huge pile of SOL", () => {
    expect(() => convertQuote({ amount: 1, currency: "cad" }, { solCad: 0.0000001, solUsd: 0.0000001 })).toThrow(/unreasonably large/);
  });
});

describe("quote freshness and drift", () => {
  const now = Date.parse("2026-12-08T12:00:00.000Z");

  it("accepts a quote from this minute and rejects a 16 minute old one", () => {
    expect(quoteIsFresh(new Date(now - 60_000).toISOString(), now)).toBe(true);
    expect(quoteIsFresh(new Date(now - QUOTE_MAX_AGE_MS).toISOString(), now)).toBe(true);
    expect(quoteIsFresh(new Date(now - QUOTE_MAX_AGE_MS - 1).toISOString(), now)).toBe(false);
  });

  it("rejects a quote stamped in the future", () => {
    expect(quoteIsFresh(new Date(now + 3 * 60_000).toISOString(), now)).toBe(false);
    expect(quoteIsFresh("not-a-date", now)).toBe(false);
  });

  it("allows a 5 percent price move and rejects a larger one", () => {
    expect(quoteDriftOk(100, 100)).toBe(true);
    expect(quoteDriftOk(105, 100)).toBe(true);
    expect(quoteDriftOk(95, 100)).toBe(true);
    expect(quoteDriftOk(106, 100)).toBe(false);
    expect(quoteDriftOk(0, 100)).toBe(false);
  });
});

describe("paymentWithinQuote", () => {
  it("matches the 1 percent shortfall band and the 5 percent ceiling", () => {
    expect(paymentWithinQuote(10_000, 10_000)).toBe(true);
    expect(paymentWithinQuote(9_900, 10_000)).toBe(true);
    expect(paymentWithinQuote(9_899, 10_000)).toBe(false);
    expect(paymentWithinQuote(10_500, 10_000)).toBe(true);
    expect(paymentWithinQuote(10_501, 10_000)).toBe(false);
    expect(paymentWithinQuote(0, 10_000)).toBe(false);
    expect(paymentWithinQuote(10.5, 10)).toBe(false);
  });
});

describe("token dashboard parsers", () => {
  it("reads a CoinGecko token snapshot", () => {
    const snapshot = parseTokenSnapshot({
      data: {
        attributes: {
          name: "Night",
          symbol: "NIGHT",
          image_url: "https://example.com/n.png",
          price_usd: "0.002",
          fdv_usd: "2000000",
          market_cap_usd: "1500000",
          total_reserve_in_usd: "80000",
          volume_usd: { h24: "12000" },
        },
      },
    });
    expect(snapshot.symbol).toBe("NIGHT");
    expect(snapshot.priceUsd).toBe(0.002);
    expect(snapshot.fdvUsd).toBe(2_000_000);
    expect(snapshot.volume24hUsd).toBe(12_000);
  });

  it("picks the deepest pool and ignores rows without an address", () => {
    const pool = pickTopPool({
      data: [
        { attributes: { address: "shallow", name: "A", reserve_in_usd: "10", volume_usd: { h24: "1" } } },
        { attributes: { address: "deep", name: "B / SOL", reserve_in_usd: "9000", volume_usd: { h24: "400" } } },
        { attributes: { name: "no address" } },
      ],
    });
    expect(pool?.address).toBe("deep");
    expect(pool?.reserveUsd).toBe(9000);
    expect(pool?.priceUsd).toBeNull();
  });

  it("sorts hourly candles oldest first and drops junk rows", () => {
    const candles = parseOhlcv({
      data: {
        attributes: {
          ohlcv_list: [
            [200, 1, 2, 0.5, 1.5, 10],
            [100, 1, 1, 1, 1, 4],
            ["nope"],
          ],
        },
      },
    });
    expect(candles.map((candle) => candle.t)).toEqual([100, 200]);
    expect(candles[1].c).toBe(1.5);
  });

  it("keeps the first eight trades", () => {
    const trades = parseTrades({
      data: [
        { attributes: { block_timestamp: "2026-12-08T00:00:00Z", kind: "buy", volume_in_usd: "12.5", tx_hash: "abc" } },
        { attributes: { block_timestamp: "2026-12-08T00:01:00Z", kind: "sell", volume_in_usd: "3", tx_hash: "def" } },
      ],
    });
    expect(trades).toEqual([
      { time: "2026-12-08T00:00:00Z", kind: "buy", volumeUsd: 12.5, tx: "abc" },
      { time: "2026-12-08T00:01:00Z", kind: "sell", volumeUsd: 3, tx: "def" },
    ]);
  });

  it("scores five points per recent backing plus one per view", () => {
    expect(trendingScore(2, 10)).toBe(20);
    expect(trendingScore(0, 3)).toBe(3);
    expect(trendingScore(Number.NaN, -4)).toBe(0);
  });
});

describe("liquidity", () => {
  it("fails with a reason when CoinGecko returns no pools", () => {
    const result = evaluateLiquidity([]);
    expect(result.pass).toBe(false);
    expect(result.reasons[0]).toMatch(/No liquidity pools/);
  });

  it("uses the deepest pool, not the first row", () => {
    const result = evaluateLiquidity(
      [
        { reserveUsd: 10, volume24hUsd: 10 },
        { reserveUsd: 5_000, volume24hUsd: 800 },
      ],
      { minReserveUsd: 1000, minVolume24hUsd: 250 },
    );
    expect(result.pass).toBe(true);
    expect(result.reserveUsd).toBe(5_000);
    expect(result.volume24hUsd).toBe(800);
    expect(result.poolCount).toBe(2);
  });

  it("names thin liquidity and a quiet pool without throwing", () => {
    const lowReserve = evaluateLiquidity(
      [{ reserveUsd: 100, volume24hUsd: 5_000 }],
      { minReserveUsd: 1000, minVolume24hUsd: 250 },
    );
    expect(lowReserve.pass).toBe(false);
    expect(lowReserve.reasons.join(" ")).toMatch(/Thin liquidity/);

    const quiet = evaluateLiquidity(
      [{ reserveUsd: 4_300, volume24hUsd: 0 }],
      { minReserveUsd: 1000, minVolume24hUsd: 250 },
    );
    expect(quiet.pass).toBe(true);
    expect(quiet.reasons.join(" ")).toMatch(/No trading yet/);
    expect(quiet.reasons.join(" ")).toMatch(/Thin liquidity/);
  });

  it("reads the mint price from the deepest pool when the coin page is empty", () => {
    const mint = "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump";
    const pool = pickTopPool({
      data: [
        {
          attributes: {
            address: "retired",
            name: "RHOZE / SOL",
            reserve_in_usd: "0",
            base_token_price_usd: "0.000001",
          },
          relationships: { base_token: { data: { id: `solana_${mint}` } } },
        },
        {
          attributes: {
            address: "AjCpwQxLsW3SbueGUD2sKpGbbtUPNt64JPcSBJ2uuUiJ",
            name: "rhoze / SOL",
            reserve_in_usd: "4300",
            base_token_price_usd: "0.0000052",
            fdv_usd: "12000",
            pool_created_at: "2025-06-01T00:00:00Z",
            volume_usd: { h24: "0" },
          },
          relationships: { base_token: { data: { id: `solana_${mint}` } } },
        },
      ],
    }, mint);
    expect(pool?.address).toBe("AjCpwQxLsW3SbueGUD2sKpGbbtUPNt64JPcSBJ2uuUiJ");
    expect(pool?.priceUsd).toBe(0.0000052);
    expect(pool?.fdvUsd).toBe(12000);
    expect(pool?.volume24hUsd).toBe(0);
  });

  it("reads string numbers from a CoinGecko pools payload", () => {
    const pools = parsePoolList({
      data: [
        {
          attributes: {
            reserve_in_usd: "4200.50",
            volume_usd: { h24: "900.25" },
          },
        },
        { attributes: { name: "ignored" } },
      ],
    });
    expect(pools).toEqual([
      { reserveUsd: 4200.5, volume24hUsd: 900.25 },
      { reserveUsd: 0, volume24hUsd: 0 },
    ]);
    expect(parsePoolList(null)).toEqual([]);
    expect(parsePoolList({ data: "nope" })).toEqual([]);
  });
});
