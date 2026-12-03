/**
 * Wallet ownership verification - client half of the
 * `verify-wallet-ownership` edge function handshake:
 *
 *   1. Ask the backend for a one-time challenge bound to this user + wallet.
 *   2. Have the connected wallet sign the exact challenge text.
 *   3. Send the signature back. The backend verifies it and only then links
 *      the wallet to the profile.
 *
 * The client never decides whether a signature is valid — it only relays the
 * server's challenge and the wallet's signature.
 */
import bs58 from "bs58";
import { supabase } from "@/integrations/supabase/client";

export const VERIFY_WALLET_FUNCTION = "verify-wallet-ownership";

/**
 * - unsupported: the wallet adapter has no signMessage()
 * - declined:    the wallet refused or failed to sign
 * - rejected:    the backend refused the request or the signature
 */
export type WalletVerificationErrorReason =
  | "unsupported"
  | "declined"
  | "rejected";

export class WalletVerificationError extends Error {
  readonly reason: WalletVerificationErrorReason;
  /** Machine-readable code from the edge function, when it sent one. */
  readonly code?: string;

  constructor(
    reason: WalletVerificationErrorReason,
    message: string,
    code?: string,
  ) {
    super(message);
    this.name = "WalletVerificationError";
    this.reason = reason;
    this.code = code;
  }
}

export type SignMessageFn = (message: Uint8Array) => Promise<Uint8Array>;
export type InvokeFn = (
  name: string,
  options: { body: Record<string, unknown> },
) => Promise<{ data: unknown; error: unknown }>;

const defaultInvoke: InvokeFn = (name, options) =>
  supabase.functions.invoke(name, options);

const GENERIC_FAILURE = "Wallet verification failed. Please try again.";

// supabase-js wraps non-2xx as FunctionsHttpError and hides the body.
// Pull the JSON body so the UI can show the backend's reason.
export async function readFunctionError(
  error: unknown,
): Promise<{ message: string; code?: string }> {
  let message = GENERIC_FAILURE;
  let code: string | undefined;
  try {
    const ctx = (error as { context?: { json?: () => Promise<unknown> } })
      ?.context;
    if (ctx && typeof ctx.json === "function") {
      const body = (await ctx.json()) as {
        error?: unknown;
        code?: unknown;
      } | null;
      if (typeof body?.error === "string") message = body.error;
      if (typeof body?.code === "string") code = body.code;
    }
  } catch {
    /* keep the generic message */
  }
  return { message, code };
}

async function callVerifyFunction(
  invoke: InvokeFn,
  body: Record<string, unknown>,
) {
  const { data, error } = await invoke(VERIFY_WALLET_FUNCTION, { body });
  if (error) {
    const { message, code } = await readFunctionError(error);
    throw new WalletVerificationError("rejected", message, code);
  }
  return (data ?? {}) as Record<string, unknown>;
}

type WalletRequest = { walletAddress: string; intent: "link" | "change" };
type Challenge = { challengeId: string; message: string };

async function requestChallenge(
  invoke: InvokeFn,
  request: WalletRequest,
): Promise<Challenge> {
  const { challengeId, message } = await callVerifyFunction(invoke, {
    action: "challenge",
    ...request,
  });
  if (typeof challengeId !== "string" || typeof message !== "string") {
    throw new WalletVerificationError(
      "rejected",
      "Couldn't start wallet verification. Please try again.",
    );
  }
  return { challengeId, message };
}

async function signChallenge(
  signMessage: SignMessageFn,
  challenge: Challenge,
): Promise<string> {
  try {
    return bs58.encode(
      await signMessage(new TextEncoder().encode(challenge.message)),
    );
  } catch {
    throw new WalletVerificationError(
      "declined",
      "Signature request was declined — your wallet was not linked.",
    );
  }
}

// Success means the backend verified this exact wallet and, for a change,
// also filed the request.
function isConfirmed(
  result: Record<string, unknown>,
  request: WalletRequest,
): boolean {
  const verified =
    result.verified === true && result.walletAddress === request.walletAddress;
  if (request.intent === "link") return verified;
  return verified && result.changeRequested === true;
}

/**
 * Runs the full challenge → sign → verify handshake for `walletAddress`.
 * With intent "link" the backend links the wallet; with "change" it files a
 * replacement request for an admin to approve. Resolves only after the
 * backend confirms; throws WalletVerificationError otherwise.
 */
export async function verifyWalletOwnership(options: {
  walletAddress: string;
  signMessage?: SignMessageFn | null;
  intent?: "link" | "change";
  invoke?: InvokeFn;
}): Promise<string> {
  const { signMessage, invoke = defaultInvoke } = options;
  if (!signMessage) {
    throw new WalletVerificationError(
      "unsupported",
      "This wallet can't sign messages, so it can't be verified. Try Phantom or Solflare.",
    );
  }
  const request: WalletRequest = {
    walletAddress: options.walletAddress,
    intent: options.intent ?? "link",
  };

  const challenge = await requestChallenge(invoke, request);
  const signature = await signChallenge(signMessage, challenge);
  const result = await callVerifyFunction(invoke, {
    action: "verify",
    ...challenge,
    walletAddress: request.walletAddress,
    signature,
  });
  if (!isConfirmed(result, request)) {
    throw new WalletVerificationError("rejected", GENERIC_FAILURE);
  }
  return request.walletAddress;
}

// WalletButton is mounted in several places at once (header, wallet panel,
// portfolio). Share one in-flight verification per key so the wallet only
// shows a single signature prompt.
const inFlight = new Map<string, Promise<string>>();

export function runWalletVerificationOnce(
  key: string,
  run: () => Promise<string>,
): Promise<string> {
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = run().finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
