/**
 * verify-token-grant request handler.
 *
 * Verifies that the caller (signed-in user) owns a Solana wallet that holds
 * the creator's pump.fun token, then upserts a 24h grant in
 * creator_token_grants. The works/storage RLS policies read this grant via
 * holds_creator_token() to unlock the creator's private feed.
 *
 * Body:
 *   { action: "challenge", creatorId, walletAddress }
 *     → stores a one-time challenge (user, wallet, creator, nonce, 5min
 *       expiry) and returns { challengeId, message, expiresAt }.
 *   { action: "grant", challengeId, walletAddress, signature (base58) }
 *     → atomically consumes the challenge, then verifies the signature over
 *       the stored message. A challenge gets exactly one attempt.
 *
 * - walletAddress must be the caller's linked wallet (profiles.wallet_address).
 * - After verifying the signature we call Solana JSON-RPC
 *   getTokenAccountsByOwner({owner: walletAddress, mint: creator.token_mint})
 *   and sum uiAmount across accounts. Any non-zero balance grants access.
 *
 * External services (database client, Solana RPC, signature check) come in as
 * dependencies so tests can run this handler with a deterministic RPC.
 */

export type TokenGrantRequest =
  | { action: "challenge"; creatorId: string; walletAddress: string }
  | {
    action: "grant";
    challengeId: string;
    walletAddress: string;
    signature: string;
  };

export interface VerifyTokenGrantDependencies {
  getEnv(name: string): string | undefined;
  createAdminClient(url: string, serviceKey: string): unknown;
  parseBody(body: unknown): { data?: TokenGrantRequest; details?: unknown };
  isValidWalletSignature(
    message: string,
    signature: string,
    walletAddress: string,
  ): boolean;
  getSolanaConfig(): { rpcUrl: string };
  fetch?: typeof fetch;
}

interface DatabaseError {
  message: string;
}

type Row = Record<string, unknown>;

interface QueryResult {
  data: Row | null;
  error: DatabaseError | null;
}

interface Query extends PromiseLike<{ error: DatabaseError | null }> {
  select(columns: string): Query;
  insert(values: Row): Query;
  update(values: Row): Query;
  upsert(values: Row, options: { onConflict: string }): Query;
  delete(): Query;
  eq(column: string, value: unknown): Query;
  is(column: string, value: null): Query;
  lte(column: string, value: string): Query;
  gt(column: string, value: string): Query;
  maybeSingle(): PromiseLike<QueryResult>;
  single(): PromiseLike<QueryResult>;
}

interface AdminClient {
  auth: {
    getUser(jwt: string): PromiseLike<{
      data: { user: { id: string } | null };
      error: DatabaseError | null;
    }>;
  };
  from(table: string): Query;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const GRANT_TTL_HOURS = 24;
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TOKEN_GRANT_PURPOSE = "rhoze-token-grant";
// Raised by the limit_open_wallet_verification_challenges trigger.
const CHALLENGE_LIMIT_ERROR = "wallet_verification_challenge_limit";

const buildChallengeMessage = (p: {
  userId: string;
  creatorId: string;
  walletAddress: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}) =>
  [
    "Rhozeland wants you to confirm you hold this creator's token.",
    "",
    "Signing unlocks their token-gated posts on your Rhozeland account. It is free and does not send a transaction.",
    "",
    `Purpose: ${TOKEN_GRANT_PURPOSE}`,
    `Creator ID: ${p.creatorId}`,
    `Wallet: ${p.walletAddress}`,
    `User ID: ${p.userId}`,
    `Nonce: ${p.nonce}`,
    `Issued At: ${p.issuedAt}`,
    `Expiration Time: ${p.expiresAt}`,
  ].join("\n");

type Caller = { admin: AdminClient; userId: string };

// The wallet must be the one verified and linked to this account.
async function linkedWalletRefusal(
  caller: Caller,
  walletAddress: string,
): Promise<Response | null> {
  const { data: profile, error } = await caller.admin
    .from("profiles")
    .select("wallet_address")
    .eq("user_id", caller.userId)
    .maybeSingle();
  if (error) return json(500, { error: error.message });
  if (!profile?.wallet_address) {
    return json(403, {
      error: "Verify a wallet in the Wallet menu before unlocking with a token.",
      code: "wallet_not_verified",
    });
  }
  if (profile.wallet_address !== walletAddress) {
    return json(403, {
      error:
        "Connect the wallet verified on your account to unlock with a token.",
      code: "wallet_not_linked",
    });
  }
  return null;
}

async function issueChallenge(
  caller: Caller,
  creatorId: string,
  walletAddress: string,
  nowIso: string,
): Promise<Response> {
  const { error: cleanupErr } = await caller.admin
    .from("wallet_verification_challenges")
    .delete()
    .eq("user_id", caller.userId)
    .is("consumed_at", null)
    .lte("expires_at", nowIso);
  if (cleanupErr) return json(500, { error: cleanupErr.message });

  const nonce = crypto.randomUUID().replace(/-/g, "");
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  const message = buildChallengeMessage({
    userId: caller.userId,
    creatorId,
    walletAddress,
    nonce,
    issuedAt: nowIso,
    expiresAt,
  });

  const { data: row, error: insertErr } = await caller.admin
    .from("wallet_verification_challenges")
    .insert({
      user_id: caller.userId,
      wallet_address: walletAddress,
      purpose: TOKEN_GRANT_PURPOSE,
      creator_id: creatorId,
      nonce,
      message,
      issued_at: nowIso,
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (insertErr?.message?.includes(CHALLENGE_LIMIT_ERROR)) {
    return json(429, {
      error: "Too many pending requests. Wait a few minutes and try again.",
      code: "too_many_requests",
    });
  }
  if (insertErr || !row) {
    return json(500, { error: insertErr?.message ?? "challenge not stored" });
  }

  return json(200, { challengeId: row.id, message, expiresAt });
}

// Sums the wallet's balance of the mint across its token accounts.
async function fetchTokenBalance(
  deps: VerifyTokenGrantDependencies,
  walletAddress: string,
  mintAddress: string,
): Promise<number> {
  const rpcRes = await (deps.fetch ?? fetch)(deps.getSolanaConfig().rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTokenAccountsByOwner",
      params: [walletAddress, { mint: mintAddress }, { encoding: "jsonParsed" }],
    }),
  });
  if (!rpcRes.ok) throw new Error(`rpc http ${rpcRes.status}`);
  const rpcJson = await rpcRes.json();
  if (rpcJson.error) throw new Error(rpcJson.error.message || "rpc error");
  let balance = 0;
  for (const acct of rpcJson?.result?.value ?? []) {
    const amount = acct?.account?.data?.parsed?.info?.tokenAmount?.uiAmount;
    if (typeof amount === "number") balance += amount;
  }
  return balance;
}

async function grantAccess(
  deps: VerifyTokenGrantDependencies,
  caller: Caller,
  request: { challengeId: string; walletAddress: string; signature: string },
  nowIso: string,
): Promise<Response> {
  const { challengeId, walletAddress, signature } = request;

  // Consume the challenge atomically: only one request can ever match.
  const { data: challenge, error: consumeErr } = await caller.admin
    .from("wallet_verification_challenges")
    .update({ consumed_at: nowIso })
    .eq("id", challengeId)
    .eq("user_id", caller.userId)
    .eq("wallet_address", walletAddress)
    .eq("purpose", TOKEN_GRANT_PURPOSE)
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("message, creator_id")
    .maybeSingle();
  if (consumeErr) return json(500, { error: consumeErr.message });
  if (!challenge) {
    return json(400, {
      error:
        "This unlock request is invalid, expired, or already used. Please try again.",
      code: "invalid_challenge",
    });
  }
  const creatorId = challenge.creator_id as string;

  // Proves the caller controls the linked wallet right now.
  if (
    !deps.isValidWalletSignature(
      challenge.message as string,
      signature,
      walletAddress,
    )
  ) {
    return json(401, { error: "signature does not match wallet" });
  }

  // Only admin approval sets the live mint; pending or rejected replacements
  // don't touch it.
  const { data: creator, error: creatorErr } = await caller.admin
    .from("profiles")
    .select("token_mint_address, token_ticker, token_generation")
    .eq("user_id", creatorId)
    .maybeSingle();
  if (creatorErr) return json(500, { error: creatorErr.message });
  if (!creator?.token_mint_address) {
    return json(404, { error: "creator has not linked a token" });
  }

  let balance: number;
  try {
    balance = await fetchTokenBalance(
      deps,
      walletAddress,
      creator.token_mint_address as string,
    );
  } catch (e) {
    return json(502, { error: `solana rpc failed: ${(e as Error).message}` });
  }

  if (balance <= 0) {
    return json(200, {
      granted: false,
      balance: 0,
      reason: "wallet does not hold this token",
    });
  }

  // The grant only counts for this token generation and this wallet.
  const expiresAt = new Date(
    Date.now() + GRANT_TTL_HOURS * 60 * 60 * 1000,
  ).toISOString();
  const { error: upsertErr } = await caller.admin
    .from("creator_token_grants")
    .upsert(
      {
        user_id: caller.userId,
        creator_id: creatorId,
        wallet_address: walletAddress,
        mint_address: creator.token_mint_address,
        token_generation: creator.token_generation,
        balance,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,creator_id" },
    );
  if (upsertErr) return json(500, { error: upsertErr.message });

  return json(200, {
    granted: true,
    balance,
    ticker: creator.token_ticker,
    expiresAt,
  });
}

export const createVerifyTokenGrantHandler = (
  deps: VerifyTokenGrantDependencies,
) =>
async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  // Auth: caller must be signed in.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "missing auth" });

  const supabaseUrl = deps.getEnv("SUPABASE_URL");
  const serviceKey = deps.getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json(500, { error: "server configuration is incomplete" });
  }
  const admin = deps.createAdminClient(supabaseUrl, serviceKey) as AdminClient;

  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData?.user) return json(401, { error: "invalid auth" });
  const caller: Caller = { admin, userId: userData.user.id };

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid json" });
  }
  const parsed = deps.parseBody(body);
  if (!parsed.data) {
    return json(400, { error: "invalid body", details: parsed.details });
  }
  const request = parsed.data;

  const refusal = await linkedWalletRefusal(caller, request.walletAddress);
  if (refusal) return refusal;

  const nowIso = new Date().toISOString();
  return request.action === "challenge"
    ? issueChallenge(caller, request.creatorId, request.walletAddress, nowIso)
    : grantAccess(deps, caller, request, nowIso);
};
