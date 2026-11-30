export interface RhozeClaimRequest {
  wallet_address: string;
  credits_to_claim: number;
  request_id: string;
}

export type RhozeClaimRequestResult =
  | { ok: true; value: RhozeClaimRequest }
  | { ok: false; error: string };

const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WALLET_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPositiveFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const isValidRequestId = (value: unknown): value is string =>
  typeof value === "string" && REQUEST_ID_PATTERN.test(value);

const isValidWalletAddress = (value: unknown): value is string =>
  typeof value === "string" && WALLET_ADDRESS_PATTERN.test(value);

export const parseRhozeClaimRequest = (body: unknown): RhozeClaimRequestResult => {
  if (!isRecord(body)) {
    return { ok: false, error: "Missing wallet_address or credits_to_claim" };
  }

  const { wallet_address, credits_to_claim, request_id } = body;
  if (!isPositiveFiniteNumber(credits_to_claim)) {
    return { ok: false, error: "Missing wallet_address or credits_to_claim" };
  }
  if (!isValidRequestId(request_id)) {
    return { ok: false, error: "A valid claim request ID is required" };
  }
  if (!isValidWalletAddress(wallet_address)) {
    return { ok: false, error: "Invalid wallet address" };
  }

  return {
    ok: true,
    value: { wallet_address, credits_to_claim, request_id },
  };
};

export interface ClaimReservation {
  status?: string;
  signature?: string | null;
}

export const completedClaimResult = (
  reservation: ClaimReservation | null | undefined,
) => {
  if (reservation?.status !== "completed" || !reservation.signature) return null;
  return {
    ok: true as const,
    success: true as const,
    signature: reservation.signature,
    idempotent: true as const,
  };
};

export const claimReservationError = (message: string): string | null => {
  if (message.includes("insufficient_credits")) {
    return "Insufficient credits for this claim";
  }
  if (message.includes("claim_request_mismatch")) {
    return "This claim request ID is already bound to a different user, wallet, or amount.";
  }
  return null;
};
