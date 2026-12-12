import { describe, expect, it } from "vitest";
import { getSolanaConfig, loadSolanaConfig, SolanaConfigError } from "./solana-rhoze-config";

describe("solana rhoze config", () => {
  it("fills DevNet defaults and does not throw when env vars are unset", () => {
    expect(() => getSolanaConfig()).not.toThrow();
    expect(() => loadSolanaConfig()).not.toThrow();

    const config = getSolanaConfig();
    expect(config.environment).toBe("devnet");
    expect(config.rhozeMint).toBe("7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump");
    expect(config.tokenProgramId).toBe("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
    expect(config.treasuryAddress.length).toBeGreaterThan(30);
    expect(config.payoutAddress.length).toBeGreaterThan(30);
    expect(config).not.toBeInstanceOf(SolanaConfigError);
  });
});
