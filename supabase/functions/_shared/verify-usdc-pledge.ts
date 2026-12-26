/**
 * Confirms a USDC transfer paid a pitch pledge.
 * Looks at token balance changes, not SOL lamports, so a fan can back in dollars on Solana.
 * Also reads the pledge memo and the sending wallet so a transfer cannot be reused.
 */
import { Connection } from "https://esm.sh/@solana/web3.js@1.98.4";
import {
  clusterForNetwork,
  memoTextsFromParsed,
  usdcMintFor,
  usdcNetworkFromEnv,
  usdcPaymentWithinQuote,
  usdcReceivedByTreasury,
  usdcSenderFromBalances,
  usdToUsdcUnits,
  type UsdcNetwork,
} from "./usdc-pledge.ts";
import { passRpcUrl } from "./anchor-backer-pass.ts";
import { verifySolanaCluster } from "./solana-cluster.ts";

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

export type UsdcTransferLoad = {
  network: UsdcNetwork;
  mint: string;
  treasury: string;
  received: number;
  payer: string | null;
  sender: string | null;
  memos: string[];
  failed: boolean;
  missing: boolean;
  clusterOk: boolean;
};

export async function loadUsdcTransfer(signature: string): Promise<UsdcTransferLoad> {
  const network = configuredNetwork();
  const mint = usdcMintFor(network);
  const treasury = pledgeTreasuryAddress();
  const connection = new Connection(passRpcUrl(network), "confirmed");
  // Refuse a RPC that is not on the cluster this function is configured for.
  let clusterOk = true;
  try {
    await verifySolanaCluster(connection, clusterForNetwork(network));
  } catch {
    clusterOk = false;
  }
  const empty: UsdcTransferLoad = {
    network, mint, treasury, received: 0, payer: null, sender: null, memos: [], failed: false, missing: true, clusterOk,
  };
  if (!clusterOk) return empty;
  const tx = await connection.getParsedTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx) return empty;
  const keys = tx.transaction.message.accountKeys ?? [];
  const first = keys[0] as { pubkey?: { toBase58?: () => string } } | string | undefined;
  const payer = typeof first === "string" ? first : first?.pubkey?.toBase58?.() ?? null;
  const instructions = [
    ...(tx.transaction.message.instructions ?? []),
    ...((tx.meta?.innerInstructions ?? []).flatMap((row) => row.instructions ?? [])),
  ];
  return {
    network,
    mint,
    treasury,
    received: usdcReceivedByTreasury(tx.meta, treasury, mint),
    payer,
    sender: usdcSenderFromBalances(tx.meta, treasury, mint),
    memos: memoTextsFromParsed(instructions as { program?: string; parsed?: unknown }[]),
    failed: !!tx.meta?.err,
    missing: false,
    clusterOk,
  };
}

export function quoteUnitsFromUsd(amountUsd: number): number | null {
  return usdToUsdcUnits(amountUsd);
}

export function usdcSettled(received: number, quoted: number): boolean {
  return usdcPaymentWithinQuote(received, quoted);
}
