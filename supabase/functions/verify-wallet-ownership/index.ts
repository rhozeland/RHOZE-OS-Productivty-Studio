/**
 * verify-wallet-ownership
 *
 * Proves the signed-in user controls a Solana wallet before that wallet is
 * linked to their profile. Both actions require a valid Supabase session; the
 * user id always comes from the JWT, never from the request body.
 *
 *   { action: "challenge", walletAddress, intent?: "link" | "change" }
 *     → stores a one-time challenge bound to (user, wallet, random nonce,
 *       5-minute expiry, purpose) and returns { challengeId, message, expiresAt }.
 *       "link" is for an account with no wallet; "change" is for proving a
 *       replacement wallet while another one is linked.
 *
 *   { action: "verify", challengeId, walletAddress, message, signature }
 *     → atomically consumes the challenge (must belong to this user and this
 *       wallet, be unexpired and unused), requires `message` to equal the
 *       issued text, verifies the base58 ed25519 signature with tweetnacl, and
 *       only then either writes profiles.wallet_address (link) or files a
 *       pending wallet_change_requests row for an admin to approve (change).
 *       The database functions link_verified_wallet and
 *       file_wallet_change_request make that write and record the proof
 *       (verified_at) in one transaction.
 *
 * A challenge gets exactly one verify attempt: a bad signature or an edited
 * message burns it, and the client must request a new one. The cap on open
 * challenges per user lives in the database.
 *
 * A wallet can be linked to only one account. The profiles_wallet_address_key
 * unique index enforces this; a wallet held by another account is reported as
 * wallet_already_in_use, and only after that wallet has signed.
 */

import {
  createClient,
  type SupabaseClient,
} from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import nacl from "https://esm.sh/tweetnacl@1.0.3";
import bs58 from "https://esm.sh/bs58@5.0.0";
import { ed25519 } from "https://esm.sh/@noble/curves@1.4.0/ed25519";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

type Failure = { status: number; code: string; error: string };

const fail = ({ status, code, error }: Failure) => json(status, { error, code });

// Every refusal this function can send.
const FAILURES = {
  methodNotAllowed: {
    status: 405,
    code: "method_not_allowed",
    error: "Method not allowed.",
  },
  signInRequired: {
    status: 401,
    code: "unauthorized",
    error: "Sign in to verify a wallet.",
  },
  sessionExpired: {
    status: 401,
    code: "unauthorized",
    error: "Your session has expired. Sign in again.",
  },
  invalidRequest: {
    status: 400,
    code: "invalid_request",
    error: "Invalid request.",
  },
  profileNotFound: {
    status: 404,
    code: "profile_not_found",
    error: "Finish setting up your profile before linking a wallet.",
  },
  alreadyLinked: {
    status: 409,
    code: "already_linked",
    error: "This wallet is already linked to your account.",
  },
  walletAlreadyLinked: {
    status: 409,
    code: "wallet_already_linked",
    error:
      "Your account is already linked to a different wallet. To switch, choose “Request wallet change” in the Wallet menu.",
  },
  noLinkedWallet: {
    status: 409,
    code: "no_linked_wallet",
    error: "Link a wallet before requesting a change.",
  },
  changePending: {
    status: 409,
    code: "change_pending",
    error: "You already have a wallet change waiting for review.",
  },
  walletChanged: {
    status: 409,
    code: "wallet_changed",
    error:
      "Your linked wallet changed after this request was signed. Start a new wallet change.",
  },
  walletInUse: {
    status: 409,
    code: "wallet_already_in_use",
    error: "This wallet is already linked to another Rhozeland account.",
  },
  tooManyRequests: {
    status: 429,
    code: "too_many_requests",
    error:
      "Too many pending wallet verifications. Wait a few minutes and try again.",
  },
  invalidChallenge: {
    status: 400,
    code: "invalid_challenge",
    error:
      "This verification request is invalid, expired, or already used. Please try again.",
  },
  messageMismatch: {
    status: 400,
    code: "message_mismatch",
    error:
      "The signed message doesn't match the verification request. Please try again.",
  },
  invalidSignature: {
    status: 401,
    code: "invalid_signature",
    error: "The signature could not be verified for this wallet.",
  },
  serverError: {
    status: 500,
    code: "server_error",
    error: "Wallet verification is unavailable right now. Please try again.",
  },
};

const LINK_PURPOSE = "rhoze-wallet-verification";
const CHANGE_PURPOSE = "rhoze-wallet-change";
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
// Raised by the limit_open_wallet_verification_challenges trigger.
const CHALLENGE_LIMIT_ERROR = "wallet_verification_challenge_limit";

const WALLET_IN_USE_INDEX = "profiles_wallet_address_key";
const CHANGE_PENDING_INDEX = "wallet_change_requests_one_pending_key";
type UniqueIndex = typeof WALLET_IN_USE_INDEX | typeof CHANGE_PENDING_INDEX;
type DbError = { code?: string; message?: string } | null;

const violates = (error: DbError, index: UniqueIndex) =>
  error?.code === "23505" && !!error.message?.includes(index);

// Raised by file_wallet_change_request when the signed-for wallet is no
// longer the linked one (another change was approved meanwhile).
const WALLET_CHANGED_ERROR = "wallet_change_wallet_changed";

const changeFilingFailure = (error: DbError): Failure | null => {
  if (violates(error, CHANGE_PENDING_INDEX)) return FAILURES.changePending;
  return error?.message?.includes(WALLET_CHANGED_ERROR) ? FAILURES.walletChanged : null;
};

// tweetnacl accepts small-order public keys, for which one fixed signature
// verifies every message. No private key stands behind them, so they can
// never prove ownership. fromHex also rejects off-curve and non-canonical
// encodings.
const isOwnableWalletKey = (pubBytes: Uint8Array) => {
  try {
    return !ed25519.ExtendedPoint.fromHex(pubBytes).isSmallOrder();
  } catch {
    return false;
  }
};

// A Solana wallet address is the base58 encoding of a 32-byte ed25519 public key.
const isWalletKey = (bytes: Uint8Array) =>
  bytes.length === nacl.sign.publicKeyLength && isOwnableWalletKey(bytes);

const isWalletAddress = (value: string) => {
  try {
    return isWalletKey(bs58.decode(value));
  } catch {
    return false;
  }
};

const WalletAddress = z
  .string()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
  .refine(isWalletAddress);

const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("challenge"),
    walletAddress: WalletAddress,
    intent: z.enum(["link", "change"]).default("link"),
  }),
  z.object({
    action: z.literal("verify"),
    challengeId: z.string().uuid(),
    walletAddress: WalletAddress,
    message: z.string().min(1).max(2000),
    signature: z.string().min(64).max(128),
  }),
]);

type Body = z.infer<typeof BodySchema>;
type ChallengeInput = Extract<Body, { action: "challenge" }>;
type VerifyInput = Extract<Body, { action: "verify" }>;

// The signed-in user, and a service-role client to act for them.
type Caller = { admin: SupabaseClient; userId: string };

// A challenge request together with the wallet the account has linked now.
type ChallengeRequest = ChallengeInput & { linked: string | null };

type ConsumedChallenge = {
  id: string;
  message: string;
  purpose: string;
  replaces_wallet: string | null;
};

type SignedMessage = {
  message: string;
  signature: string;
  walletAddress: string;
};

const randomNonce = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

const buildChallengeMessage = (p: {
  userId: string;
  walletAddress: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  replaces: string | null;
}) =>
  [
    "Rhozeland wants you to verify ownership of this Solana wallet.",
    "",
    p.replaces
      ? "Signing requests that this wallet replace the wallet linked to your Rhozeland account. An admin must approve the change. It is free and does not send a transaction."
      : "Signing links this wallet to your Rhozeland account. It is free and does not send a transaction.",
    "",
    `Purpose: ${p.replaces ? CHANGE_PURPOSE : LINK_PURPOSE}`,
    `Wallet: ${p.walletAddress}`,
    ...(p.replaces ? [`Replaces: ${p.replaces}`] : []),
    `User ID: ${p.userId}`,
    `Nonce: ${p.nonce}`,
    `Issued At: ${p.issuedAt}`,
    `Expiration Time: ${p.expiresAt}`,
  ].join("\n");

const isValidSignature = ({ message, signature, walletAddress }: SignedMessage) => {
  try {
    const sigBytes = bs58.decode(signature);
    const pubBytes = bs58.decode(walletAddress);
    if (sigBytes.length !== nacl.sign.signatureLength) return false;
    if (!isWalletKey(pubBytes)) return false;
    return nacl.sign.detached.verify(
      new TextEncoder().encode(message),
      sigBytes,
      pubBytes,
    );
  } catch {
    return false;
  }
};

async function loadProfile(caller: Caller) {
  const { data, error } = await caller.admin
    .from("profiles")
    .select("wallet_address")
    .eq("user_id", caller.userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Runs a head-only count query and reports whether it matched anything.
async function hasRows(
  query: PromiseLike<{ count: number | null; error: unknown }>,
) {
  const { count, error } = await query;
  if (error) throw error;
  return (count ?? 0) > 0;
}

const hasPendingChange = (caller: Caller) =>
  hasRows(
    caller.admin
      .from("wallet_change_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", caller.userId)
      .eq("status", "pending"),
  );

// Earlier, friendlier refusal only; profiles_wallet_address_key stays the
// final check.
const isLinkedToOtherAccount = (
  caller: Caller,
  wallet: { walletAddress: string },
) =>
  hasRows(
    caller.admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("wallet_address", wallet.walletAddress)
      .neq("user_id", caller.userId),
  );

// A link never replaces an existing wallet; a change needs one to replace.
// Whether another account holds the wallet is only revealed after it signs,
// so challenges can't be used to probe addresses.
async function challengeRefusal(
  caller: Caller,
  request: ChallengeRequest,
): Promise<Failure | null> {
  if (request.linked === request.walletAddress) return FAILURES.alreadyLinked;
  if (request.intent === "link") {
    return request.linked ? FAILURES.walletAlreadyLinked : null;
  }
  if (!request.linked) return FAILURES.noLinkedWallet;
  return (await hasPendingChange(caller)) ? FAILURES.changePending : null;
}

// Housekeeping: drop this user's expired, never-used challenges.
async function deleteExpiredChallenges(caller: Caller, now: Date) {
  const { error } = await caller.admin
    .from("wallet_verification_challenges")
    .delete()
    .eq("user_id", caller.userId)
    .is("consumed_at", null)
    .lte("expires_at", now.toISOString());
  if (error) throw error;
}

function newChallengeRow(caller: Caller, request: ChallengeRequest, now: Date) {
  const isChange = request.intent === "change";
  const replaces = isChange ? request.linked : null;
  const nonce = randomNonce();
  const issuedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS).toISOString();
  const message = buildChallengeMessage({
    userId: caller.userId,
    walletAddress: request.walletAddress,
    nonce,
    issuedAt,
    expiresAt,
    replaces,
  });
  return {
    user_id: caller.userId,
    wallet_address: request.walletAddress,
    purpose: isChange ? CHANGE_PURPOSE : LINK_PURPOSE,
    replaces_wallet: replaces,
    nonce,
    message,
    issued_at: issuedAt,
    expires_at: expiresAt,
  };
}

async function issueChallenge(caller: Caller, request: ChallengeRequest) {
  const now = new Date();
  await deleteExpiredChallenges(caller, now);

  const challenge = newChallengeRow(caller, request, now);
  const { data: row, error } = await caller.admin
    .from("wallet_verification_challenges")
    .insert(challenge)
    .select("id")
    .single();
  if (error?.message?.includes(CHALLENGE_LIMIT_ERROR)) {
    return fail(FAILURES.tooManyRequests);
  }
  if (error) throw error;

  return json(200, {
    challengeId: row.id,
    message: challenge.message,
    expiresAt: challenge.expires_at,
  });
}

async function createChallenge(caller: Caller, input: ChallengeInput) {
  const profile = await loadProfile(caller);
  if (!profile) return fail(FAILURES.profileNotFound);

  const request = { ...input, linked: profile.wallet_address || null };
  const refusal = await challengeRefusal(caller, request);
  if (refusal) return fail(refusal);
  return await issueChallenge(caller, request);
}

// 1. Consume the challenge atomically. Matching on the session user and the
//    submitted wallet means a challenge issued to another user or for
//    another wallet never matches (and is not burned by the attempt).
async function consumeChallenge(
  caller: Caller,
  input: VerifyInput,
): Promise<ConsumedChallenge | null> {
  const nowIso = new Date().toISOString();
  const { data, error } = await caller.admin
    .from("wallet_verification_challenges")
    .update({ consumed_at: nowIso })
    .eq("id", input.challengeId)
    .eq("user_id", caller.userId)
    .eq("wallet_address", input.walletAddress)
    .in("purpose", [LINK_PURPOSE, CHANGE_PURPOSE])
    .is("consumed_at", null)
    .gt("expires_at", nowIso)
    .select("id, message, purpose, replaces_wallet")
    .maybeSingle();
  if (error) throw error;
  return data;
}

function signatureRefusal(
  challenge: ConsumedChallenge,
  input: VerifyInput,
): Failure | null {
  // 2. The wallet must have signed exactly what we issued.
  if (input.message !== challenge.message) return FAILURES.messageMismatch;
  // 3. Verify the ed25519 signature against the wallet's public key.
  const valid = isValidSignature({
    message: challenge.message,
    signature: input.signature,
    walletAddress: input.walletAddress,
  });
  return valid ? null : FAILURES.invalidSignature;
}

async function verifyChallenge(caller: Caller, input: VerifyInput) {
  const challenge = await consumeChallenge(caller, input);
  if (!challenge) return fail(FAILURES.invalidChallenge);

  const refusal = signatureRefusal(challenge, input);
  if (refusal) return fail(refusal);

  return challenge.purpose === CHANGE_PURPOSE
    ? await fileWalletChange(caller, input, challenge)
    : await linkWallet(caller, input, challenge);
}

function linkOutcome(outcome: unknown, input: VerifyInput) {
  switch (outcome) {
    case "linked":
      // Also when the same wallet was linked meanwhile, e.g. from another tab.
      return json(200, { verified: true, walletAddress: input.walletAddress });
    case "wallet_already_linked":
      return fail(FAILURES.walletAlreadyLinked);
    case "profile_not_found":
      return fail(FAILURES.profileNotFound);
    default:
      throw new Error(`link_verified_wallet returned ${String(outcome)}`);
  }
}

// 4. Only now link the wallet — and only if the account has none yet.
//    link_verified_wallet writes it and records the proof in one
//    transaction. If another account holds the wallet (or links it
//    concurrently), the unique index rejects the write.
async function linkWallet(
  caller: Caller,
  input: VerifyInput,
  challenge: ConsumedChallenge,
) {
  const { data: outcome, error } = await caller.admin.rpc(
    "link_verified_wallet",
    { _user_id: caller.userId, _challenge_id: challenge.id },
  );
  if (violates(error, WALLET_IN_USE_INDEX)) return fail(FAILURES.walletInUse);
  if (error) throw error;
  return linkOutcome(outcome, input);
}

async function changeRefusal(
  caller: Caller,
  input: VerifyInput,
  challenge: ConsumedChallenge,
): Promise<Failure | null> {
  const profile = await loadProfile(caller);
  if (!profile) return FAILURES.profileNotFound;
  const linked = profile.wallet_address || null;
  if (!linked) return FAILURES.noLinkedWallet;
  if (linked === input.walletAddress) return FAILURES.alreadyLinked;
  // The signature authorizes replacing the wallet named in the message only.
  if (linked !== challenge.replaces_wallet) return FAILURES.walletChanged;
  // If another account links it while the request is pending, approval fails
  // on the unique index instead.
  return (await isLinkedToOtherAccount(caller, input))
    ? FAILURES.walletInUse
    : null;
}

// The replacement only takes effect once an admin approves it.
async function fileWalletChange(
  caller: Caller,
  input: VerifyInput,
  challenge: ConsumedChallenge,
) {
  const refusal = await changeRefusal(caller, input, challenge);
  if (refusal) return fail(refusal);

  // Files the request and records the proof in one transaction, so a failure
  // can't leave a pending request that process_wallet_change would refuse.
  const { error } = await caller.admin.rpc("file_wallet_change_request", {
    _user_id: caller.userId,
    _challenge_id: challenge.id,
  });
  const failure = changeFilingFailure(error);
  if (failure) return fail(failure);
  if (error) throw error;

  return json(200, {
    verified: true,
    walletAddress: input.walletAddress,
    changeRequested: true,
  });
}

const createAdminClient = () =>
  createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

// The caller must be signed in. The user id comes from the JWT only.
async function authenticate(req: Request): Promise<Caller | Failure> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return FAILURES.signInRequired;
  const jwt = authHeader.slice("Bearer ".length).trim();

  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data?.user) return FAILURES.sessionExpired;
  return { admin, userId: data.user.id };
}

async function parseBody(req: Request): Promise<Body | null> {
  try {
    const parsed = BodySchema.safeParse(await req.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function handle(req: Request) {
  const caller = await authenticate(req);
  if ("status" in caller) return fail(caller);

  const body = await parseBody(req);
  if (!body) return fail(FAILURES.invalidRequest);

  return body.action === "challenge"
    ? await createChallenge(caller, body)
    : await verifyChallenge(caller, body);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return fail(FAILURES.methodNotAllowed);

  try {
    return await handle(req);
  } catch (e) {
    console.error(
      "verify-wallet-ownership failed:",
      (e as Error)?.message ?? e,
    );
    return fail(FAILURES.serverError);
  }
});
