/**
 * Devnet SOL transfers for Rhozeland Backer.
 * The shared wallet helper in src/lib/solana.ts stays on mainnet for credits.
 * This file never opens a mainnet connection.
 */
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  clusterApiUrl,
} from "@solana/web3.js";

const DEVNET = "devnet" as const;

/**
 * Default DevNet treasury for Rhozeland Backer.
 * This is the $RHOZE deployer address, already public as TREASURY_ADDRESS
 * in verify-sol-payment. A project can still set its own devnet_treasury.
 * VITE_BACKER_DEVNET_TREASURY overrides the default. It is not a secret.
 */
export const DEVNET_TREASURY_ADDRESS =
  (import.meta.env.VITE_BACKER_DEVNET_TREASURY as string | undefined)?.trim()
  || "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";

export const getDevnetConnection = () => new Connection(clusterApiUrl(DEVNET), "confirmed");

/** Build a transfer for an exact lamport count from a CoinGecko quote. */
export async function createDevnetTransfer(
  from: PublicKey,
  to: PublicKey,
  lamports: number,
): Promise<Transaction> {
  if (!Number.isInteger(lamports) || lamports <= 0) {
    throw new Error("Lamports must be a positive whole number");
  }
  const connection = getDevnetConnection();
  const transaction = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from,
      toPubkey: to,
      lamports,
    }),
  );
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  transaction.recentBlockhash = blockhash;
  transaction.lastValidBlockHeight = lastValidBlockHeight;
  transaction.feePayer = from;
  return transaction;
}

export async function confirmDevnetTransaction(signature: string) {
  const connection = getDevnetConnection();
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  return connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
}

/** Solana Explorer on the Devnet cluster. */
export function devnetExplorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

