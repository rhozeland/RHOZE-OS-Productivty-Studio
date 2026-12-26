/**
 * Confirms a USDC transfer paid a pitch pledge.
 * Looks at token balance changes, not SOL lamports, so a fan can back in dollars on Solana.
 */
import { Connection } from "https://esm.sh/@solana/web3.js@1.98.4";
import { usdcMintFor, usdcNetworkFromEnv, usdcPaymentWithinQuote, usdcReceivedByTreasury, usdToUsdcUnits, type UsdcNetwork } from "./usdc-pledge.ts";
import { passRpcUrl } from "./anchor-backer-pass.ts";

export { usdcReceivedByTreasury };

function envGet(name: string): string {
  try {
    return (globalThis as { Deno?: { env: { get: (key: string) => string | undefined } } }).Deno?.env.get(name)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function pledgeTreasuryAddress(): string {
  return envGet("BACKER_USDC_TREASURY")
    || envGet("SOLANA_TREASURY_WALLET")
    || envGet("VITE_SOLANA_TREASURY_WALLET")
    || "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";
}

export function configuredNetwork(): UsdcNetwork {
  return usdcNetworkFromEnv(envGet("SOLANA_ENV") || envGet("VITE_SOLANA_ENV"));
}

export async function loadUsdcTransfer(signature: string): Promise<{
  network: UsdcNetwork;
  mint: string;
  treasury: string;
  received: number;
  payer: string | null;
  failed: boolean;
  missing: boolean;
}> {
  const network = configuredNetwork();
  const mint = usdcMintFor(network);
  const treasury = pledgeTreasuryAddress();
  const connection = new Connection(passRpcUrl(network), "confirmed");
  const tx = await connection.getParsedTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx) {
    return { network, mint, treasury, received: 0, payer: null, failed: false, missing: true };
  }
  const keys = tx.transaction.message.accountKeys ?? [];
  const first = keys[0] as { pubkey?: { toBase58?: () => string } } | string | undefined;
  const payer = typeof first === "string" ? first : first?.pubkey?.toBase58?.() ?? null;
  return {
    network,
    mint,
    treasury,
    received: usdcReceivedByTreasury(tx.meta, treasury, mint),
    payer,
    failed: !!tx.meta?.err,
    missing: false,
  };
}

export function quoteUnitsFromUsd(amountUsd: number): number | null {
  return usdToUsdcUnits(amountUsd);
}

export function usdcSettled(received: number, quoted: number): boolean {
  return usdcPaymentWithinQuote(received, quoted);
}
