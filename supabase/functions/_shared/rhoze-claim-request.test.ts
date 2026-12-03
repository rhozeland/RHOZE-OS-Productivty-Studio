import { describe, expect, it } from "vitest";
import {
  claimReservationError,
  completedClaimResult,
  parseRhozeClaimRequest,
} from "./rhoze-claim-request";

const validRequest = {
  wallet_address: "11111111111111111111111111111111",
  credits_to_claim: 25,
  request_id: "52a6ce55-9acd-4fef-bc22-133fc62162fa",
};

describe("$RHOZE claim request rules", () => {
  it.each([
    ["missing body", null],
    ["invalid wallet", { ...validRequest, wallet_address: "0OIl-not-a-wallet" }],
    ["missing wallet", { ...validRequest, wallet_address: undefined }],
    ["zero amount", { ...validRequest, credits_to_claim: 0 }],
    ["negative amount", { ...validRequest, credits_to_claim: -1 }],
    ["NaN amount", { ...validRequest, credits_to_claim: Number.NaN }],
    ["infinite amount", { ...validRequest, credits_to_claim: Number.POSITIVE_INFINITY }],
    ["invalid request ID", { ...validRequest, request_id: "not-a-uuid" }],
  ])("rejects %s before reserving a claim", (_label, request) => {
    expect(parseRhozeClaimRequest(request).ok).toBe(false);
  });

  it("parses a valid claim request", () => {
    expect(parseRhozeClaimRequest(validRequest)).toEqual({ ok: true, value: validRequest });
  });

  it("returns the stored result for a duplicate completed claim", () => {
    expect(completedClaimResult({ status: "completed", signature: "existing-signature" }))
      .toEqual({
        ok: true,
        success: true,
        signature: "existing-signature",
        idempotent: true,
      });
  });

  it("does not treat incomplete reservations as completed duplicates", () => {
    expect(completedClaimResult({ status: "pending", signature: "pending-signature" })).toBeNull();
    expect(completedClaimResult({ status: "completed", signature: null })).toBeNull();
  });

  it("rejects reusing a request ID with different claim details", () => {
    expect(claimReservationError("claim_request_mismatch"))
      .toBe("This claim request ID is already bound to a different user, wallet, or amount.");
  });
});
