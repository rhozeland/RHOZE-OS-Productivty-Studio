/**
 * Anchors a Backer Pass as a Solana memo receipt.
 * When the signer secret is missing (tests, local, first deploy), this returns
 * null and the pass row is still written. Mainnet is used only when configured.
 */
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "https://esm.sh/@solana/web3.js@1.98.4";
import bs58 from "https://esm.sh/bs58@4.0.1";
import { passMemo, usdcNetworkFromEnv, type PassAnchorInput, type UsdcNetwork } from "./usdc-pledge.ts";

export type { PassAnchorInput };
export { passMemo };

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

/** Deno is missing in Vitest. Read env without throwing so unit tests stay offline. */
function envGet(name: string): string {
  try {
    return (globalThis as { Deno?: { env: { get: (key: string) => string | undefined } } }).Deno?.env.get(name)?.trim() ?? "";
  } catch {
    return "";
  }
}

/** Read SOLANA_ENV, accepting mainnet-beta as mainnet. Blank stays on DevNet. */
export function passNetwork(): UsdcNetwork {
  return usdcNetworkFromEnv(envGet("SOLANA_ENV") || envGet("VITE_SOLANA_ENV"));
}

export function passRpcUrl(network: UsdcNetwork): string {
  const configured = envGet("SOLANA_RPC_URL") || envGet("VITE_SOLANA_RPC_URL");
  if (configured) return configured;
  return network === "mainnet" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";
}

function decodeJsonSecret(raw: string): Uint8Array | null {
  const parsed = JSON.parse(raw) as number[];
  if (!Array.isArray(parsed) || parsed.length < 64) return null;
  return Uint8Array.from(parsed);
}

function decodeSecret(raw: string): Uint8Array | null {
  if (!raw) return null;
  try {
    if (raw.startsWith("[")) return decodeJsonSecret(raw);
    return bs58.decode(raw);
  } catch {
    return null;
  }
}

function signerFromEnv(): Keypair | null {
  const secret = decodeSecret(envGet("BACKER_PASS_SIGNER_SECRET") || envGet("SOLANA_TREASURY_SECRET"));
  if (!secret || secret.length < 64) return null;
  try {
    return Keypair.fromSecretKey(secret);
  } catch {
    return null;
  }
}

/**
 * Sends a memo on the configured cluster and returns the signature.
 * Returns null when no signer is configured, so tests never need a live key.
 */
export async function anchorBackerPass(input: PassAnchorInput): Promise<string | null> {
  const signer = signerFromEnv();
  if (!signer) return null;
  const connection = new Connection(passRpcUrl(passNetwork()), "confirmed");
  const tx = new Transaction().add(new TransactionInstruction({
    keys: [{ pubkey: signer.publicKey, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: new TextEncoder().encode(passMemo(input)),
  }));
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.feePayer = signer.publicKey;
  tx.sign(signer);
  const signature = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  return signature;
}
