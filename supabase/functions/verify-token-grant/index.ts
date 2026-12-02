/**
 * verify-token-grant — Pillar 2.
 *
 * Lets a signed-in user unlock a creator's token-gated posts by proving their
 * verified wallet holds the creator's token. The request handling lives in
 * ../_shared/verify-token-grant-handler.ts; this entry point wires in the
 * Supabase client, Solana RPC config, and wallet signature check.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { getSolanaConfig } from "../_shared/solana-config.ts";
import { isValidWalletSignature } from "../_shared/wallet-signature.ts";
import { createVerifyTokenGrantHandler } from "../_shared/verify-token-grant-handler.ts";

const WalletAddress = z.string().min(32).max(48);

const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("challenge"),
    creatorId: z.string().uuid(),
    walletAddress: WalletAddress,
  }),
  z.object({
    action: z.literal("grant"),
    challengeId: z.string().uuid(),
    walletAddress: WalletAddress,
    signature: z.string().min(64).max(128),
  }),
]);

const parseBody = (body: unknown) => {
  const parsed = BodySchema.safeParse(body);
  return parsed.success
    ? { data: parsed.data }
    : { details: parsed.error.flatten() };
};

Deno.serve(createVerifyTokenGrantHandler({
  getEnv: (name) => Deno.env.get(name),
  createAdminClient: (url, serviceKey) =>
    createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  parseBody,
  isValidWalletSignature,
  getSolanaConfig,
}));
