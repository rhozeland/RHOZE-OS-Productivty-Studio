/**
 * Confirms a USDC transfer paid a pitch pledge.
 * Looks at token balance changes, not SOL lamports, so a fan can back in dollars on Solana.
 * Also reads the pledge memo and the sending wallet so a transfer cannot be reused.
 */
import { Connection } from "https://esm.sh/@solana/web3.js@1.98.4";
import {
  usdcMintFor,
  usdcNetworkFromEnv,
  usdcPaymentWithinQuote,
  usdcReceivedByTreasury,
  usdToUsdcUnits,
  type UsdcNetwork,
} from "./usdc-pledge.ts";
import {
  clusterForNetwork,
  memoTextsFromParsed,
  usdcSenderFromBalances,
} from "./usdc-pledge-bind.ts";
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
  const clusterOk = await rpcMatchesCluster(connection, network);
  const empty = emptyTransfer({ network, mint, treasury, clusterOk });
  if (!clusterOk) return empty;
  const tx = await connection.getParsedTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!tx) return empty;
  return filledTransfer(empty, tx);
}

async function rpcMatchesCluster(connection: Connection, network: UsdcNetwork): Promise<boolean> {
  try {
    await verifySolanaCluster(connection, clusterForNetwork(network));
    return true;
  } catch {
    return false;
  }
}

function emptyTransfer(input: {
  network: UsdcNetwork;
  mint: string;
  treasury: string;
  clusterOk: boolean;
}): UsdcTransferLoad {
  return {
    network: input.network,
    mint: input.mint,
    treasury: input.treasury,
    received: 0,
    payer: null,
    sender: null,
    memos: [],
    failed: false,
    missing: true,
    clusterOk: input.clusterOk,
  };
}

function payerFromTx(tx: { transaction: { message: { accountKeys?: unknown[] } } }): string | null {
  const first = (tx.transaction.message.accountKeys ?? [])[0] as { pubkey?: { toBase58?: () => string } } | string | undefined;
  if (!first) return null;
  if (typeof first === "string") return first;
  return first.pubkey?.toBase58?.() ?? null;
}

function instructionsFromTx(tx: {
  transaction: { message: { instructions?: unknown[] } };
  meta?: { innerInstructions?: { instructions?: unknown[] }[] | null } | null;
}): { program?: string; parsed?: unknown }[] {
  const outer = tx.transaction.message.instructions ?? [];
  const inner = (tx.meta?.innerInstructions ?? []).flatMap((row) => row.instructions ?? []);
  return [...outer, ...inner] as { program?: string; parsed?: unknown }[];
}

function filledTransfer(
  empty: UsdcTransferLoad,
  tx: {
    transaction: { message: { accountKeys?: unknown[]; instructions?: unknown[] } };
    meta?: {
      err?: unknown;
      preTokenBalances?: unknown[];
      postTokenBalances?: unknown[];
      innerInstructions?: { instructions?: unknown[] }[] | null;
    } | null;
  },
): UsdcTransferLoad {
  const accounts = { treasury: empty.treasury, mint: empty.mint };
  return {
    ...empty,
    received: usdcReceivedByTreasury(tx.meta, empty.treasury, empty.mint),
    payer: payerFromTx(tx),
    sender: usdcSenderFromBalances(tx.meta, accounts),
    memos: memoTextsFromParsed(instructionsFromTx(tx)),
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
