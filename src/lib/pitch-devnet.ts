/**
 * DevNet SOL test transfer for a pledge.
 * The connection is DevNet only. Mainnet transfers are refused.
 */
import { PublicKey, type Connection, type ParsedTransactionWithMeta } from "@solana/web3.js";
import { cadToSol } from "@/lib/coingecko";
import {
  confirmDevnetTransaction,
  createDevnetTransfer,
  DEVNET_TREASURY_ADDRESS,
  devnetExplorerTxUrl,
  getDevnetConnection,
} from "@/lib/solana-devnet";
import { getSolanaConnectionConfig } from "@/lib/solana-config";

export const PLEDGE_CLUSTER = "devnet" as const;

export function pledgeTreasuryAddress(): string {
  const preferred = import.meta.env.VITE_SOLANA_TREASURY_WALLET as string | undefined;
  const trimmed = preferred?.trim();
  if (trimmed) return trimmed;
  return DEVNET_TREASURY_ADDRESS;
}

export function assertDevnetOnly(environment: string): void {
  if (environment !== "devnet") {
    throw new Error("Mainnet is off. This button sends a DevNet test transfer only.");
  }
}

export function solLamports(amountCad: number, solCad: number): number | null {
  const sol = cadToSol(amountCad, solCad);
  if (sol == null || !(sol > 0)) return null;
  const lamports = Math.round(sol * 1_000_000_000);
  return lamports > 0 ? lamports : null;
}

export type TransferCheck = {
  source: string;
  destination: string;
  lamports: number;
};

type ParsedIx = {
  program?: string;
  parsed?: { type?: string; info?: { source?: string; destination?: string; lamports?: number } };
};

/** True when the confirmed transaction is the exact DevNet transfer we asked for. */
export function parsedTransferMatches(instructions: ParsedIx[], expected: TransferCheck): boolean {
  return instructions.some((instruction) => {
    const info = instruction.parsed?.info;
    return instruction.program === "system"
      && instruction.parsed?.type === "transfer"
      && info?.source === expected.source
      && info?.destination === expected.destination
      && Number(info?.lamports) === expected.lamports;
  });
}

export function transactionMatches(
  tx: ParsedTransactionWithMeta | null,
  expected: TransferCheck,
): boolean {
  const instructions = tx?.transaction.message.instructions ?? [];
  return parsedTransferMatches(instructions as ParsedIx[], expected);
}

export async function sendDevnetPledge(options: {
  from: PublicKey;
  lamports: number;
  sendTransaction: (transaction: import("@solana/web3.js").Transaction, connection: Connection) => Promise<string>;
  treasury?: string;
}): Promise<{ signature: string; cluster: typeof PLEDGE_CLUSTER; explorerUrl: string }> {
  assertDevnetOnly(getSolanaConnectionConfig().environment);
  const destination = new PublicKey(options.treasury ?? pledgeTreasuryAddress());
  const connection = getDevnetConnection();
  const transaction = await createDevnetTransfer(options.from, destination, options.lamports);
  const signature = await options.sendTransaction(transaction, connection);
  const confirmation = await confirmDevnetTransaction(signature);
  if (confirmation.value.err) {
    throw new Error("DevNet did not confirm the test transfer.");
  }
  const parsed = await connection.getParsedTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  const expected: TransferCheck = {
    source: options.from.toBase58(),
    destination: destination.toBase58(),
    lamports: options.lamports,
  };
  if (!transactionMatches(parsed, expected)) {
    throw new Error("The DevNet transaction does not match this pledge.");
  }
  return { signature, cluster: PLEDGE_CLUSTER, explorerUrl: devnetExplorerTxUrl(signature) };
}
