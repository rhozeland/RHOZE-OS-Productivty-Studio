/**
 * verify-token-grant request handler.
 *
 * Verifies that the caller (signed-in user) owns a Solana wallet that holds
 * the creator's pump.fun token, then upserts a 24h grant in
 * creator_token_grants. Works access uses holds_creator_token(); gated storage
 * remains subscriber-only and is not unlocked directly by this grant.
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

type ChallengeRequest = Extract<TokenGrantRequest, { action: "challenge" }>;
type GrantRequest = Extract<TokenGrantRequest, { action: "grant" }>;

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
  rpc(name: string, args: Row): PromiseLike<{
    data: unknown;
    error: DatabaseError | null;
  }>;
}

type Caller = { admin: AdminClient; userId: string };
type LiveToken = { mint: string; ticker: unknown; generation: unknown };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GRANT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TOKEN_GRANT_PURPOSE = "rhoze-token-grant";
// Raised by the limit_open_wallet_verification_challenges trigger.
const CHALLENGE_LIMIT_ERROR = "wallet_verification_challenge_limit";
const UI_AMOUNT_PATH = ["account", "data", "parsed", "info", "tokenAmount", "uiAmount"];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

// Ends the request early with this response; the handler returns it.
class Refusal extends Error {
  response: Response;

  constructor(response: Response) {
    super("request refused");
    this.response = response;
  }
}

function refuse(status: number, body: unknown): never {
  throw new Refusal(json(status, body));
}

// Database errors end the request with a 500 carrying the database message.
function requireOk(error: DatabaseError | null): void {
  if (error) refuse(500, { error: error.message });
}

function readRow(result: QueryResult): Row | null {
  requireOk(result.error);
  return result.data;
}

const isRecord = (value: unknown): value is Row =>
  typeof value === "object" && value !== null;

// Reads a nested field, or undefined when any step is missing.
const pick = (value: unknown, path: string[]): unknown =>
  path.reduce<unknown>(
    (current, key) => (isRecord(current) ? current[key] : undefined),
    value,
  );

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

// ── Request intake ────────────────────────────────────────────────────────

function preflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  return req.method === "POST" ? null : json(405, { error: "method not allowed" });
}

function createAdmin(deps: VerifyTokenGrantDependencies): AdminClient {
  const url = deps.getEnv("SUPABASE_URL");
  const serviceKey = deps.getEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    refuse(500, { error: "server configuration is incomplete" });
  }
  return deps.createAdminClient(url, serviceKey) as AdminClient;
}

async function userIdFromToken(admin: AdminClient, authHeader: string): Promise<string> {
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data?.user) refuse(401, { error: "invalid auth" });
  return data.user.id;
}

// Caller must be signed in.
async function authenticate(
  deps: VerifyTokenGrantDependencies,
  req: Request,
): Promise<Caller> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) refuse(401, { error: "missing auth" });
  const admin = createAdmin(deps);
  return { admin, userId: await userIdFromToken(admin, authHeader) };
}

async function readRequest(
  deps: VerifyTokenGrantDependencies,
  req: Request,
): Promise<TokenGrantRequest> {
  const body = await req.json().catch(() => refuse(400, { error: "invalid json" }));
  const parsed = deps.parseBody(body);
  if (!parsed.data) refuse(400, { error: "invalid body", details: parsed.details });
  return parsed.data;
}

// The wallet must be the one verified and linked to this account.
async function requireLinkedWallet(caller: Caller, walletAddress: string): Promise<void> {
  const profile = readRow(
    await caller.admin
      .from("profiles")
      .select("wallet_address")
      .eq("user_id", caller.userId)
      .maybeSingle(),
  );
  const linkedWallet = profile?.wallet_address;
  if (!linkedWallet) {
    refuse(403, {
      error: "Verify a wallet in the Wallet menu before unlocking with a token.",
      code: "wallet_not_verified",
    });
  }
  if (linkedWallet !== walletAddress) {
    refuse(403, {
      error: "Connect the wallet verified on your account to unlock with a token.",
      code: "wallet_not_linked",
    });
  }
}

// ── action: "challenge" ───────────────────────────────────────────────────

async function deleteExpiredChallenges(caller: Caller, nowIso: string): Promise<void> {
  const { error } = await caller.admin
    .from("wallet_verification_challenges")
    .delete()
    .eq("user_id", caller.userId)
    .is("consumed_at", null)
    .lte("expires_at", nowIso);
  requireOk(error);
}

const isChallengeLimit = (error: DatabaseError | null) =>
  Boolean(error?.message?.includes(CHALLENGE_LIMIT_ERROR));

async function storeChallenge(caller: Caller, challenge: Row): Promise<unknown> {
  const { data, error } = await caller.admin
    .from("wallet_verification_challenges")
    .insert(challenge)
    .select("id")
    .single();
  if (isChallengeLimit(error)) {
    refuse(429, {
      error: "Too many pending requests. Wait a few minutes and try again.",
      code: "too_many_requests",
    });
  }
  return readRow({ data, error })?.id;
}

async function issueChallenge(
  caller: Caller,
  request: ChallengeRequest,
  nowIso: string,
): Promise<Response> {
  await deleteExpiredChallenges(caller, nowIso);

  const nonce = crypto.randomUUID().replace(/-/g, "");
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  const message = buildChallengeMessage({
    userId: caller.userId,
    creatorId: request.creatorId,
    walletAddress: request.walletAddress,
    nonce,
    issuedAt: nowIso,
    expiresAt,
  });
  const challengeId = await storeChallenge(caller, {
    user_id: caller.userId,
    wallet_address: request.walletAddress,
    purpose: TOKEN_GRANT_PURPOSE,
    creator_id: request.creatorId,
    nonce,
    message,
    issued_at: nowIso,
    expires_at: expiresAt,
  });

  return json(200, { challengeId, message, expiresAt });
}

// ── action: "grant" ───────────────────────────────────────────────────────

// Consumes the challenge atomically: only one request can ever match.
async function consumeChallenge(
  caller: Caller,
  request: GrantRequest,
  nowIso: string,
): Promise<Row> {
  const challenge = readRow(
    await caller.admin
      .from("wallet_verification_challenges")
      .update({ consumed_at: nowIso })
      .eq("id", request.challengeId)
      .eq("user_id", caller.userId)
      .eq("wallet_address", request.walletAddress)
      .eq("purpose", TOKEN_GRANT_PURPOSE)
      .is("consumed_at", null)
      .gt("expires_at", nowIso)
      .select("message, creator_id")
      .maybeSingle(),
  );
  if (!challenge) {
    refuse(400, {
      error:
        "This unlock request is invalid, expired, or already used. Please try again.",
      code: "invalid_challenge",
    });
  }
  return challenge;
}

// Proves the caller controls the linked wallet right now.
function requireSignature(
  deps: VerifyTokenGrantDependencies,
  challenge: Row,
  request: GrantRequest,
): void {
  const signed = deps.isValidWalletSignature(
    String(challenge.message),
    request.signature,
    request.walletAddress,
  );
  if (!signed) refuse(401, { error: "signature does not match wallet" });
}

// Only admin approval sets the live mint; pending or rejected replacements
// don't touch it.
async function loadLiveToken(caller: Caller, creatorId: string): Promise<LiveToken> {
  const creator = readRow(
    await caller.admin
      .from("profiles")
      .select("token_mint_address, token_ticker, token_generation")
      .eq("user_id", creatorId)
      .maybeSingle(),
  );
  if (!creator?.token_mint_address) {
    refuse(404, { error: "creator has not linked a token" });
  }
  return {
    mint: String(creator.token_mint_address),
    ticker: creator.token_ticker,
    generation: creator.token_generation,
  };
}

async function callSolanaRpc(
  deps: VerifyTokenGrantDependencies,
  params: unknown[],
): Promise<unknown> {
  const send = deps.fetch ?? fetch;
  const res = await send(deps.getSolanaConfig().rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTokenAccountsByOwner",
      params,
    }),
  });
  if (!res.ok) throw new Error(`rpc http ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "rpc error");
  return body;
}

// Sums uiAmount across the wallet's token accounts for the mint.
function sumUiAmounts(rpcBody: unknown): number {
  const accounts = pick(rpcBody, ["result", "value"]) ?? [];
  if (!Array.isArray(accounts)) throw new Error("rpc result is not a list");
  return accounts.reduce<number>((total, account) => {
    const amount = pick(account, UI_AMOUNT_PATH);
    return typeof amount === "number" ? total + amount : total;
  }, 0);
}

async function fetchTokenBalance(
  deps: VerifyTokenGrantDependencies,
  walletAddress: string,
  mint: string,
): Promise<number> {
  try {
    const body = await callSolanaRpc(deps, [
      walletAddress,
      { mint },
      { encoding: "jsonParsed" },
    ]);
    return sumUiAmounts(body);
  } catch (e) {
    return refuse(502, { error: `solana rpc failed: ${(e as Error).message}` });
  }
}

// Saves the grant for this wallet and token generation, but only if both are
// still current: a snapshot taken before the token or wallet changed (while
// Solana was answering) must not replace a newer grant.
async function saveGrant(
  caller: Caller,
  grant: { creatorId: string; walletAddress: string; token: LiveToken; balance: number },
): Promise<string> {
  const expiresAt = new Date(Date.now() + GRANT_TTL_MS).toISOString();
  const { data: saved, error } = await caller.admin.rpc("record_token_grant", {
    _user_id: caller.userId,
    _creator_id: grant.creatorId,
    _wallet_address: grant.walletAddress,
    _mint_address: grant.token.mint,
    _token_generation: grant.token.generation,
    _balance: grant.balance,
    _expires_at: expiresAt,
  });
  requireOk(error);
  if (saved !== true) {
    refuse(409, {
      error:
        "This creator's token or your linked wallet changed while we checked your balance. Please try again.",
      code: "grant_outdated",
    });
  }
  return expiresAt;
}

async function grantAccess(
  deps: VerifyTokenGrantDependencies,
  caller: Caller,
  request: GrantRequest,
  nowIso: string,
): Promise<Response> {
  const challenge = await consumeChallenge(caller, request, nowIso);
  requireSignature(deps, challenge, request);
  const creatorId = String(challenge.creator_id);
  const token = await loadLiveToken(caller, creatorId);
  const balance = await fetchTokenBalance(deps, request.walletAddress, token.mint);

  if (balance <= 0) {
    return json(200, {
      granted: false,
      balance: 0,
      reason: "wallet does not hold this token",
    });
  }

  const expiresAt = await saveGrant(caller, {
    creatorId,
    walletAddress: request.walletAddress,
    token,
    balance,
  });
  return json(200, { granted: true, balance, ticker: token.ticker, expiresAt });
}

// ── Entry point ───────────────────────────────────────────────────────────

async function handleRequest(
  deps: VerifyTokenGrantDependencies,
  req: Request,
): Promise<Response> {
  const caller = await authenticate(deps, req);
  const request = await readRequest(deps, req);
  await requireLinkedWallet(caller, request.walletAddress);

  const nowIso = new Date().toISOString();
  return request.action === "challenge"
    ? issueChallenge(caller, request, nowIso)
    : grantAccess(deps, caller, request, nowIso);
}

const toResponse = (error: unknown): Response => {
  if (error instanceof Refusal) return error.response;
  throw error;
};

export const createVerifyTokenGrantHandler = (
  deps: VerifyTokenGrantDependencies,
) =>
async (req: Request): Promise<Response> =>
  preflight(req) ?? handleRequest(deps, req).catch(toResponse);
