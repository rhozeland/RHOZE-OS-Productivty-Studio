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
import {
  usdcPledgeMemo,
  usdcSenderFromBalances,
  claimedNetworkMatches,
  clusterMatchesNetwork,
  memoBindsPledge,
  memoTextsFromParsed,
} from "../../supabase/functions/_shared/usdc-pledge-bind";
import { passBelongsToUser, pledgeOpensBackstage, verifiedWallet } from "../../supabase/functions/_shared/holder-gate-access";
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
      amountCad: 25,
    })).toContain("rhoze:backer-pass");
    expect(signatureToBase58(new Uint8Array([1, 2, 3])).length).toBeGreaterThan(0);
  });

  it("binds a USDC transfer memo to one pledge and rejects a reused signature memo", () => {
    const pledgeId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const memo = usdcPledgeMemo({ pledgeId });
    expect(memoBindsPledge({ memos: [memo], pledgeId })).toBe(true);
    expect(memoBindsPledge({ memos: [memo], pledgeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" })).toBe(false);
    expect(memoTextsFromParsed([{ program: "spl-memo", parsed: memo }])).toEqual([memo]);
  });

  it("requires the browser, pledge, and server to name the same cluster", () => {
    expect(claimedNetworkMatches({ claimed: "mainnet-beta", network: "mainnet" })).toBe(true);
    expect(claimedNetworkMatches({ claimed: "devnet", network: "mainnet" })).toBe(false);
    expect(claimedNetworkMatches({ claimed: "", network: "devnet" })).toBe(false);
    expect(claimedNetworkMatches({ claimed: "foo", network: "devnet" })).toBe(false);
    expect(clusterMatchesNetwork({ cluster: "mainnet-beta", network: "mainnet" })).toBe(true);
    expect(clusterMatchesNetwork({ cluster: "devnet", network: "mainnet" })).toBe(false);
  });

  it("reads the wallet that sent the USDC", () => {
    const mint = MAINNET_USDC_MINT;
    const treasury = "Treasury111111111111111111111111111111111";
    const sender = "Sender1111111111111111111111111111111111";
    expect(usdcSenderFromBalances({
      preTokenBalances: [
        { mint, owner: sender, uiTokenAmount: { amount: "80000" } },
        { mint, owner: treasury, uiTokenAmount: { amount: "1000" } },
      ],
      postTokenBalances: [
        { mint, owner: sender, uiTokenAmount: { amount: "30000" } },
        { mint, owner: treasury, uiTokenAmount: { amount: "51000" } },
      ],
    }, { treasury, mint })).toBe(sender);
  });
});

describe("Backstage holder access", () => {
  it("unlocks a pass only for the signed-in owner", () => {
    const pass = { id: "p1", backer_id: "user-a", network: "mainnet", on_chain_mint: null };
    expect(passBelongsToUser(pass, "user-a")).toBe(true);
    expect(passBelongsToUser(pass, "user-b")).toBe(false);
  });

  it("uses a coin wallet only after that wallet is verified and locked", () => {
    expect(verifiedWallet({ wallet_address: "Wallet111", wallet_locked: true })).toBe("Wallet111");
    expect(verifiedWallet({ wallet_address: "Wallet111", wallet_locked: false })).toBeNull();
  });

  it("opens Cozal Backstage only at the Backstage reward", () => {
    const cozal = "33333333-3333-4333-8333-333333333333";
    expect(pledgeOpensBackstage({ pitchId: cozal, amountCad: 25, rewardTier: "Front Row", status: "paid" })).toBe(false);
    expect(pledgeOpensBackstage({ pitchId: cozal, amountCad: 100, rewardTier: "Backstage", status: "paid" })).toBe(true);
    expect(pledgeOpensBackstage({ pitchId: cozal, amountCad: 500, rewardTier: "Producer Circle", status: "paid" })).toBe(true);
    expect(pledgeOpensBackstage({ pitchId: cozal, amountCad: 100, rewardTier: "Backstage", status: "pending" })).toBe(false);
  });
});
