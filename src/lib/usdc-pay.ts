/**
 * One USDC payment: quote, send, then ask the server to confirm.
 * The Back sheet calls this. Square checkout stays in pitch-db.
 */
import type { PublicKey, Transaction } from "@solana/web3.js";
import {
  asPublicKey,
  createUsdcTransfer,
  startUsdcPledge,
  usdcConnection,
  verifyUsdcPledge,
  type UsdcPledgeQuote,
} from "@/lib/usdc-pledge";

export type UsdcPayInput = {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  adapterKey: PublicKey | null;
  connected: boolean;
  sendTransaction?: (tx: Transaction, connection: ReturnType<typeof usdcConnection>) => Promise<string>;
  privySend?: (tx: Transaction) => Promise<string>;
  onNeedWallet: () => void;
  onQuote: (quote: UsdcPledgeQuote) => void;
};

export async function payPitchWithUsdc(input: UsdcPayInput): Promise<{ pledgeId: string; signature: string; amountCad: number }> {
  const started = await startUsdcPledge({
    pitchId: input.pitchId,
    amountCad: input.amountCad,
    rewardTier: input.rewardTier,
  });
  input.onQuote(started);
  const from = input.adapterKey;
  if (!from) {
    input.onNeedWallet();
    throw new Error("Connect a Solana wallet, or sign in with email or Google, then try USDC again.");
  }
  const tx = await createUsdcTransfer({
    from,
    treasury: started.treasury,
    mint: started.usdc_mint,
    units: started.usdc_units,
    pledgeId: started.pledgeId,
  });
  const signature = await broadcastUsdc(tx, input);
  await verifyUsdcPledge(started.pledgeId, signature, started.network);
  return { pledgeId: started.pledgeId, signature, amountCad: started.amount_cad };
}

async function broadcastUsdc(tx: Transaction, input: UsdcPayInput): Promise<string> {
  if (input.connected && input.sendTransaction) {
    return input.sendTransaction(tx, usdcConnection());
  }
  if (input.privySend) return input.privySend(tx);
  throw new Error("Connect a Solana wallet to pay with USDC.");
}

export function payerKey(connected: boolean, publicKey: PublicKey | null, privyAddress: string | null): PublicKey | null {
  if (connected && publicKey) return publicKey;
  return asPublicKey(privyAddress);
}
