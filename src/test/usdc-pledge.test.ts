import { describe, expect, it } from "vitest";
import {
  backerSeatLabel,
  passMemo,
  usdToUsdcUnits,
  usdcMintFor,
  usdcNetworkFromEnv,
  usdcPaymentWithinQuote,
  usdcReceivedByTreasury,
  MAINNET_USDC_MINT,
  DEVNET_USDC_MINT,
} from "../../supabase/functions/_shared/usdc-pledge";
import { signatureToBase58 } from "@/lib/usdc-pledge";

describe("USDC pledge math", () => {
  it("treats mainnet-beta as mainnet and keeps a blank env on DevNet", () => {
    expect(usdcNetworkFromEnv("mainnet-beta")).toBe("mainnet");
    expect(usdcNetworkFromEnv("mainnet")).toBe("mainnet");
    expect(usdcNetworkFromEnv("")).toBe("devnet");
    expect(usdcMintFor("mainnet")).toBe(MAINNET_USDC_MINT);
    expect(usdcMintFor("devnet")).toBe(DEVNET_USDC_MINT);
  });

  it("turns a CoinGecko USD amount into USDC base units", () => {
    expect(usdToUsdcUnits(72.4)).toBe(72_400_000);
    expect(usdToUsdcUnits(0)).toBeNull();
  });

  it("accepts a USDC payment within 1% of the quote", () => {
    expect(usdcPaymentWithinQuote(99, 100)).toBe(true);
    expect(usdcPaymentWithinQuote(98, 100)).toBe(false);
  });

  it("reads the treasury USDC increase from token balances", () => {
    const mint = MAINNET_USDC_MINT;
    const treasury = "Treasury111111111111111111111111111111111";
    expect(usdcReceivedByTreasury({
      preTokenBalances: [{ mint, owner: treasury, uiTokenAmount: { amount: "1000" } }],
      postTokenBalances: [{ mint, owner: treasury, uiTokenAmount: { amount: "51000" } }],
    }, treasury, mint)).toBe(50000);
  });

  it("prints a live Backer seat and never a token dollar figure", () => {
    expect(backerSeatLabel(0)).toBe("Be Backer #1");
    expect(backerSeatLabel(12)).toBe("Backer #12");
  });

  it("builds a memo receipt and a base58 signature", () => {
    expect(passMemo({
      pitchId: "33333333-3333-4333-8333-333333333333",
      pledgeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      backerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      amountCad: 25,
    })).toContain("rhoze:backer-pass");
    expect(signatureToBase58(new Uint8Array([1, 2, 3])).length).toBeGreaterThan(0);
  });
});
