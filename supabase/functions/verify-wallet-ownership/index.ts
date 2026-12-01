import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import bs58 from "https://esm.sh/bs58@5.0.0";
import { isOwnableWalletKey, isValidWalletSignature } from "../_shared/wallet-signature.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

const ChallengeSchema = z.object({
  action: z.literal("challenge"),
  walletAddress: z.string().min(32).max(44),
  intent: z.enum(["link", "change"]),
});

const VerifySchema = z.object({
  action: z.literal("verify"),
  challengeId: z.string().uuid(),
  walletAddress: z.string().min(32).max(44),
  message: z.string().min(1).max(1000),
  signature: z.string().min(80).max(100),
});

const BodySchema = z.discriminatedUnion("action", [
  ChallengeSchema,
  VerifySchema,
]);

type WalletIntent = z.infer<typeof ChallengeSchema>["intent"];

function isOwnableAddress(address: string): boolean {
  try {
    const bytes = bs58.decode(address);
    return bytes.length === 32 && isOwnableWalletKey(bytes);
  } catch {
    return false;
  }
}

async function authenticate(
  authorization: string,
  supabaseUrl: string,
  anonKey: string,
): Promise<{ userId: string; client: SupabaseClient } | Response> {
  if (!authorization.startsWith("Bearer ")) {
    return json(401, { error: "invalid authorization" });
  }

  const token = authorization.slice("Bearer ".length).trim();
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return json(401, { error: "invalid authorization" });
  return { userId: data.user.id, client };
}

async function getProfile(
  admin: SupabaseClient,
  userId: string,
): Promise<Record<string, unknown> | Response> {
  const { data, error } = await admin
    .from("profiles")
    .select("wallet_address,username,display_name")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Wallet verification profile lookup failed", error);
    return json(500, { error: "could not load wallet profile" });
  }
  if (!data) return json(404, { error: "account profile could not be found" });
  return data;
}

async function createChallenge(
  admin: SupabaseClient,
  userId: string,
  profile: Record<string, unknown>,
  walletAddress: string,
  intent: WalletIntent,
): Promise<Response> {
  const currentWallet =
    typeof profile.wallet_address === "string" ? profile.wallet_address : null;

  if (intent === "link" && currentWallet) {
    return json(409, {
      error: "A wallet is already linked. Request a wallet change instead.",
      code: "wallet_already_linked",
    });
  }
  if (intent === "change" && !currentWallet) {
    return json(409, {
      error: "Link a wallet before requesting a wallet change.",
      code: "wallet_not_linked",
    });
  }
  if (currentWallet === walletAddress) {
    return json(409, {
      error: "This wallet is already linked to your account.",
      code: "wallet_already_linked",
    });
  }

  const { data: existingWallet, error: existingWalletError } = await admin
    .from("profiles")
    .select("user_id")
    .eq("wallet_address", walletAddress)
    .neq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (existingWalletError) {
    console.error("Wallet ownership lookup failed", existingWalletError);
    return json(500, { error: "could not verify wallet availability" });
  }
  if (existingWallet) {
    return json(409, {
      error: "This wallet is already linked to another Rhozeland account.",
      code: "wallet_already_in_use",
    });
  }

  const challengeId = crypto.randomUUID();
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + 5 * 60_000);
  const handle =
    typeof profile.username === "string" && profile.username
      ? `@${profile.username}`
      : typeof profile.display_name === "string" && profile.display_name
        ? profile.display_name
        : "your account";
  const message = [
    "Rhozeland wallet ownership verification",
    `Action: ${intent}`,
    `Wallet: ${walletAddress}`,
    `Account: ${handle} (${userId})`,
    `Nonce: ${challengeId}`,
    `Issued At: ${issuedAt.toISOString()}`,
  ].join("\n");

  const { error } = await admin.from("wallet_verification_challenges").insert({
    id: challengeId,
    user_id: userId,
    wallet_address: walletAddress,
    intent,
    message,
    expires_at: expiresAt.toISOString(),
  });
  if (error) {
    console.error("Wallet verification challenge insert failed", error);
    return json(500, { error: "could not create wallet verification challenge" });
  }

  return json(200, {
    challengeId,
    message,
    expiresAt: expiresAt.toISOString(),
  });
}

async function verifyChallenge(
  admin: SupabaseClient,
  userId: string,
  challengeId: string,
  walletAddress: string,
  message: string,
  signature: string,
): Promise<Response> {
  const { data: challenge, error: challengeError } = await admin
    .from("wallet_verification_challenges")
    .select("id,wallet_address,intent,message,expires_at,consumed_at")
    .eq("id", challengeId)
    .eq("user_id", userId)
    .maybeSingle();

  if (challengeError) {
    console.error("Wallet verification challenge lookup failed", challengeError);
    return json(500, { error: "could not load wallet verification challenge" });
  }
  if (!challenge) return json(404, { error: "wallet verification challenge not found" });
  if (challenge.consumed_at) {
    return json(409, { error: "wallet verification challenge has already been used" });
  }
  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    return json(410, { error: "wallet verification challenge expired; request a new one" });
  }
  if (challenge.wallet_address !== walletAddress || challenge.message !== message) {
    return json(400, { error: "wallet verification challenge does not match" });
  }
  if (!isValidWalletSignature(message, signature, walletAddress)) {
    return json(401, { error: "signature does not match the wallet" });
  }

  const intent = challenge.intent as WalletIntent;
  const { data: completed, error: completionError } = await admin.rpc(
    "complete_wallet_verification",
    {
      _challenge_id: challengeId,
      _user_id: userId,
      _wallet_address: walletAddress,
      _intent: intent,
    },
  );
  if (completionError) {
    console.error("Wallet verification completion failed", completionError);
    return json(500, { error: "could not complete wallet verification" });
  }
  if (completed !== true) {
    return json(409, {
      error: "The wallet or account changed. Request a new verification challenge.",
      code: "wallet_verification_stale",
    });
  }

  return json(200, {
    verified: true,
    walletAddress,
    ...(intent === "change" ? { changeRequested: true } : {}),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json(401, { error: "missing authorization" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error("Wallet verification function environment is incomplete");
    return json(500, { error: "wallet verification is not configured" });
  }

  let input: unknown;
  try {
    input = await req.json();
  } catch {
    return json(400, { error: "invalid JSON body" });
  }
  const parsed = BodySchema.safeParse(input);
  if (!parsed.success) {
    return json(400, { error: "invalid request", details: parsed.error.flatten() });
  }

  const authenticated = await authenticate(authorization, supabaseUrl, anonKey);
  if (authenticated instanceof Response) return authenticated;

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!isOwnableAddress(parsed.data.walletAddress)) {
    return json(400, { error: "invalid or non-signable Solana wallet address" });
  }

  const profile = await getProfile(admin, authenticated.userId);
  if (profile instanceof Response) return profile;

  if (parsed.data.action === "challenge") {
    return createChallenge(
      admin,
      authenticated.userId,
      profile,
      parsed.data.walletAddress,
      parsed.data.intent,
    );
  }

  return verifyChallenge(
    admin,
    authenticated.userId,
    parsed.data.challengeId,
    parsed.data.walletAddress,
    parsed.data.message,
    parsed.data.signature,
  );
});
