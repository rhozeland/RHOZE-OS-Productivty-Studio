import { describe, expect, it, vi } from "vitest";
import {
  verifyWalletMessage,
  type WalletSignatureAdapter,
} from "../../supabase/functions/_shared/wallet-signature-verifier.ts";

const createAdapter = (
  isOwnablePublicKey: (publicKeyBytes: Uint8Array) => boolean,
): WalletSignatureAdapter => ({
  decodeBase58: (value) => new Uint8Array(value === "signature" ? 64 : 32),
  signatureLength: 64,
  publicKeyLength: 32,
  isOwnablePublicKey,
  verifyDetached: vi.fn(() => true),
});

describe("verifyWalletMessage", () => {
  it("rejects small-order public keys before signature verification", () => {
    const adapter = createAdapter(() => false);

    expect(verifyWalletMessage("challenge", "signature", "wallet", adapter))
      .toBe(false);
    expect(adapter.verifyDetached).not.toHaveBeenCalled();
  });

  it("checks detached signatures for ownable keys", () => {
    const adapter = createAdapter(() => true);

    expect(verifyWalletMessage("challenge", "signature", "wallet", adapter))
      .toBe(true);
    expect(adapter.verifyDetached).toHaveBeenCalledWith(
      new TextEncoder().encode("challenge"),
      new Uint8Array(64),
      new Uint8Array(32),
    );
  });

  it("rejects malformed signature encodings", () => {
    const adapter = createAdapter(() => {
      throw new Error("malformed key");
    });
    adapter.decodeBase58 = () => {
      throw new Error("malformed signature");
    };

    expect(verifyWalletMessage("challenge", "bad", "wallet", adapter))
      .toBe(false);
    expect(adapter.verifyDetached).not.toHaveBeenCalled();
  });
});
