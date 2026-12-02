import { describe, expect, it } from "vitest";
import { parseProposalId, resolveProposalAnchorState } from "./proposal-anchor";

const proposal = {
  client_id: "client-user",
  specialist_id: "specialist-user",
  client_signature_hash: "client-hash",
  specialist_signature_hash: "specialist-hash",
  client_signature_tx: null,
  specialist_signature_tx: null,
};

describe("proposal signature anchor request rules", () => {
  it("rejects missing and malformed proposal IDs", () => {
    expect(parseProposalId(null)).toBeNull();
    expect(parseProposalId({})).toBeNull();
    expect(parseProposalId({ proposal_id: "not-a-uuid" })).toBeNull();
    expect(parseProposalId({ proposal_id: 42 })).toBeNull();
  });

  it("accepts a UUID proposal ID", () => {
    expect(parseProposalId({ proposal_id: "52a6ce55-9acd-4fef-bc22-133fc62162fa" }))
      .toBe("52a6ce55-9acd-4fef-bc22-133fc62162fa");
  });

  it("returns the existing signature for a duplicate anchor request", () => {
    const state = resolveProposalAnchorState("client-user", {
      ...proposal,
      client_signature_tx: "existing-signature",
    });

    expect(state).toEqual({
      kind: "already-anchored",
      side: "client",
      signature: "existing-signature",
    });
  });

  it("rejects callers outside the proposal and callers who have not signed", () => {
    expect(resolveProposalAnchorState("other-user", proposal))
      .toEqual({ kind: "not-a-party" });
    expect(resolveProposalAnchorState("specialist-user", {
      ...proposal,
      specialist_signature_hash: null,
    })).toEqual({ kind: "unsigned", side: "specialist" });
  });
});
