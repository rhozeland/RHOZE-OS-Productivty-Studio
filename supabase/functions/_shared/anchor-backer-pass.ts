/**
 * Anchors a Backer Pass as a Solana memo receipt.
 * When the signer secret is missing (tests, local, first deploy), this returns
 * null and the pass row is still written. Mainnet is used only when configured.
 */
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "https://esm.sh/@solana/web3.js@1.98.4";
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

function decodeSecret(raw: string): Uint8Array | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed) as number[];
      if (!Array.isArray(parsed) || parsed.length < 64) return null;
      return Uint8Array.from(parsed);
    }
    // Base58 secret keys are 64 bytes once decoded. Keep this tiny and local.
    return decodeBase58(trimmed);
  } catch {
    return null;
  }
}

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decodeBase58(value: string): Uint8Array | null {
  const bytes = [0];
  for (const character of value) {
    const digit = BASE58.indexOf(character);
    if (digit < 0) return null;
    let carry = digit;
    for (let index = 0; index < bytes.length; index += 1) {
      carry += bytes[index] * 58;
      bytes[index] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const character of value) {
    if (character !== "1") break;
    bytes.push(0);
  }
  return Uint8Array.from(bytes.reverse());
}

export function encodeBase58(bytes: Uint8Array): string {
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let index = 0; index < digits.length; index += 1) {
      carry += digits[index] << 8;
      digits[index] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const byte of bytes) {
    if (byte !== 0) break;
    out += "1";
  }
  for (let index = digits.length - 1; index >= 0; index -= 1) out += BASE58[digits[index]];
  return out;
}

function signerFromEnv(): Keypair | null {
  const raw = envGet("BACKER_PASS_SIGNER_SECRET") || envGet("SOLANA_TREASURY_SECRET");
  const secret = decodeSecret(raw);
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
  const network = passNetwork();
  const connection = new Connection(passRpcUrl(network), "confirmed");
  const memo = passMemo(input);
  const tx = new Transaction().add(new TransactionInstruction({
    keys: [{ pubkey: signer.publicKey, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: new TextEncoder().encode(memo),
  }));
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  tx.feePayer = signer.publicKey;
  tx.sign(signer);
  const signature = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  return signature;
}
