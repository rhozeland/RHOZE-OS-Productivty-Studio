/**
 * Browser helpers for paying a pitch in USDC on Solana.
 * Square card checkout stays in pitch-db. This file never opens Square.
 */
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import bs58 from "bs58";
import { invokeEdge } from "@/lib/backer-api";
import { getSolanaConnectionConfig } from "@/lib/solana-config";
import {
  USDC_DECIMALS,
  usdcMintFor,
  usdcNetworkFromEnv,
  type UsdcNetwork,
} from "../../supabase/functions/_shared/usdc-pledge.ts";
import { usdcPledgeMemo } from "../../supabase/functions/_shared/usdc-pledge-bind.ts";

export {
  backerSeatLabel,
  usdcMintFor,
  usdcNetworkFromEnv,
  usdToUsdcUnits,
} from "../../supabase/functions/_shared/usdc-pledge.ts";

export type UsdcPledgeQuote = {
  pledgeId: string;
  amount_cad: number;
  amount_usd: number;
  amount_sol: number;
  amount_usdc: number;
  usdc_units: number;
  usdc_mint: string;
  treasury: string;
  network: UsdcNetwork;
  cluster: string;
  rates: { sol_cad: number; sol_usd: number };
  quoted_at: string;
  source: "coingecko";
};

export type UsdcSettleResult = {
  success: boolean;
  status: string;
  pledge_id: string;
  signature: string;
  pass_id?: string | null;
  amount_usdc?: number;
};

/** Live cluster for USDC. Blank Vite env stays on DevNet so tests never hit mainnet. */
export function currentUsdcNetwork(): UsdcNetwork {
  try {
    return usdcNetworkFromEnv(getSolanaConnectionConfig().environment);
  } catch {
    return usdcNetworkFromEnv(import.meta.env.VITE_SOLANA_ENV);
  }
}

export function usdcConnection(): Connection {
  try {
    return new Connection(getSolanaConnectionConfig().rpcUrl, "confirmed");
  } catch {
    const network = currentUsdcNetwork();
    const rpc = network === "mainnet" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";
    return new Connection(rpc, "confirmed");
  }
}

export function pledgeUsdcTreasury(): string {
  const preferred = (import.meta.env.VITE_USDC_TREASURY as string | undefined)?.trim()
    || (import.meta.env.VITE_SOLANA_TREASURY_WALLET as string | undefined)?.trim();
  return preferred || "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";
}

/** Starts a pending USDC pledge and returns the live CoinGecko quote. */
export async function startUsdcPledge(input: {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
}): Promise<UsdcPledgeQuote> {
  return invokeEdge<UsdcPledgeQuote>("usdc-pledge-start", {
    pitchId: input.pitchId,
    amountCad: input.amountCad,
    rewardTier: input.rewardTier ?? "",
  });
}

/** Asks the server to confirm the USDC landed and to issue the Backer Pass. */
export async function verifyUsdcPledge(
  pledgeId: string,
  signature: string,
  network: UsdcNetwork,
): Promise<UsdcSettleResult> {
  return invokeEdge<UsdcSettleResult>("verify-backer-settlement", {
    pledge_id: pledgeId,
    signature,
    // The server rejects the settle if this cluster disagrees with SOLANA_ENV.
    network,
  });
}

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

/** Builds a USDC transfer, creating the treasury token account when it is missing. */
export async function createUsdcTransfer(options: {
  from: PublicKey;
  treasury: string;
  mint: string;
  units: number;
  pledgeId: string;
  connection?: Connection;
}): Promise<Transaction> {
  if (!Number.isInteger(options.units) || options.units <= 0) {
    throw new Error("USDC amount must be a positive whole number of base units");
  }
  const connection = options.connection ?? usdcConnection();
  const mint = new PublicKey(options.mint);
  const treasury = new PublicKey(options.treasury);
  const fromAta = getAssociatedTokenAddressSync(mint, options.from);
  const toAta = getAssociatedTokenAddressSync(mint, treasury);
  const tx = new Transaction();
  const dest = await connection.getAccountInfo(toAta);
  if (!dest) {
    // First USDC payment to this treasury needs the token account opened.
    tx.add(createAssociatedTokenAccountInstruction(options.from, toAta, treasury, mint));
  }
  tx.add(createTransferCheckedInstruction(
    fromAta,
    mint,
    toAta,
    options.from,
    options.units,
    USDC_DECIMALS,
  ));
  // Unique memo so settlement can bind this transfer to this pledge only.
  tx.add(new TransactionInstruction({
    keys: [{ pubkey: options.from, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(usdcPledgeMemo({ pledgeId: options.pledgeId }), "utf-8"),
  }));
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.lastValidBlockHeight = latest.lastValidBlockHeight;
  tx.feePayer = options.from;
  return tx;
}

export function encodeTx(tx: Transaction): Uint8Array {
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false });
}

/** Privy returns a raw signature. The rest of the app stores base58. */
export function signatureToBase58(signature: Uint8Array | string): string {
  if (typeof signature === "string") return signature;
  return bs58.encode(signature);
}

export function explorerTxUrl(signature: string, network: UsdcNetwork): string {
  const cluster = network === "mainnet" ? "" : "?cluster=devnet";
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
}

export function defaultUsdcMint(): string {
  return usdcMintFor(currentUsdcNetwork());
}

/** Parse a wallet address. Null when the string is not a Solana public key. */
export function asPublicKey(address: string | null): PublicKey | null {
  if (!address) return null;
  try {
    return new PublicKey(address);
  } catch {
    return null;
  }
}
