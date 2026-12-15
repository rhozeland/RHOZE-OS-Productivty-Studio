import { describe, expect, it } from "vitest";
import { assertDevnetOnly, parsedTransferMatches, solLamports } from "@/lib/pitch-devnet";

describe("devnet pledge transfer", () => {
  it("turns a CAD amount into lamports with the CoinGecko rate", () => {
    expect(solLamports(200, 200)).toBe(1_000_000_000);
    expect(solLamports(10, 0)).toBeNull();
  });

  it("accepts only the exact system transfer", () => {
    const expected = { source: "from", destination: "treasury", lamports: 5 };
    expect(parsedTransferMatches([
      { program: "system", parsed: { type: "transfer", info: expected } },
    ], expected)).toBe(true);
    expect(parsedTransferMatches([
      { program: "system", parsed: { type: "transfer", info: { ...expected, lamports: 4 } } },
    ], expected)).toBe(false);
  });

  it("refuses a mainnet environment", () => {
    expect(() => assertDevnetOnly("mainnet")).toThrow(/Mainnet is off/);
    expect(() => assertDevnetOnly("devnet")).not.toThrow();
  });
});
