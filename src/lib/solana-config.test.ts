import { PublicKey } from "@solana/web3.js";
import {
  DEVNET_FALLBACK_WALLET,
  DEVNET_RHOZE_MINT,
  resolveSolanaConnectionConfig,
  resolveSolanaConfig,
  SPL_TOKEN_PROGRAM_ID,
} from "./solana-config";

const validInput = {
  rhozeMint: PublicKey.unique().toBase58(),
  tokenProgramId: PublicKey.unique().toBase58(),
  treasuryAddress: PublicKey.unique().toBase58(),
  payoutAddress: PublicKey.unique().toBase58(),
};

describe("resolveSolanaConfig", () => {
  it("resolves the wallet connection without requiring transaction assets", () => {
    expect(
      resolveSolanaConnectionConfig({
        environment: "devnet",
        rpcUrl: "https://api.devnet.solana.com",
      }),
    ).toEqual({
      environment: "devnet",
      cluster: "devnet",
      rpcUrl: "https://api.devnet.solana.com",
    });
  });

  it("treats mainnet-beta as Mainnet so production Vite configs stay valid", () => {
    expect(
      resolveSolanaConnectionConfig(
        {
          environment: "mainnet-beta",
          rpcUrl: "https://api.mainnet-beta.solana.com",
        },
        "production",
      ),
    ).toEqual({
      environment: "mainnet",
      cluster: "mainnet-beta",
      rpcUrl: "https://api.mainnet-beta.solana.com",
    });
  });

  it("routes an explicitly configured production profile to Mainnet", () => {
    expect(
      resolveSolanaConnectionConfig(
        {
          environment: "mainnet",
          rpcUrl: "https://rpc.example.test/mainnet",
        },
        "production",
      ),
    ).toEqual({
      environment: "mainnet",
      cluster: "mainnet-beta",
      rpcUrl: "https://rpc.example.test/mainnet",
    });
  });

  it("defaults non-production builds to a disabled Devnet profile", () => {
    expect(resolveSolanaConfig(validInput)).toMatchObject({
      environment: "devnet",
      cluster: "devnet",
      solPaymentsEnabled: false,
      rhozePaymentsEnabled: false,
      claimsEnabled: false,
      anchoringEnabled: false,
    });
  });

  it("requires production builds to explicitly select and configure Mainnet", () => {
    for (const environment of [undefined, "", "   "]) {
      for (const mode of ["development", "production"]) {
        for (const rpcUrl of [undefined, "https://api.mainnet-beta.solana.com", "https://API.MAINNET.SOLANA.COM/rpc"]) {
          expect(resolveSolanaConfig({ ...validInput, environment, rpcUrl }, mode)).toMatchObject({
            environment: "devnet",
            cluster: "devnet",
            rpcUrl: "https://api.devnet.solana.com",
          });
        }
      }
    }
    expect(() =>
      resolveSolanaConfig(
        { ...validInput, environment: "mainnet" },
        "production",
      ),
    ).toThrow(/mainnet requires an explicit rpcUrl/);
  });

  it("rejects a Devnet profile pointing at Mainnet", () => {
    expect(() =>
      resolveSolanaConfig({
        ...validInput,
        environment: "devnet",
        rpcUrl: "https://api.mainnet-beta.solana.com",
      }),
    ).toThrow(/devnet cannot use a mainnet RPC URL/);
  });

  it.each([
    "https://api.mainnet-beta.solana.com",
    "https://API.MAINNET.SOLANA.COM/rpc",
  ])("rejects official Mainnet RPC hosts for Devnet (%s)", (rpcUrl) => {
    expect(() => resolveSolanaConnectionConfig({ environment: "devnet", rpcUrl }))
      .toThrow(/devnet cannot use a mainnet RPC URL/);
  });

  it.each([
    "https://rpc.example.test/mainnet",
    "https://api.mainnet-beta.solana.com.evil.test/rpc",
  ])("allows custom or lookalike Devnet RPC URLs (%s)", (rpcUrl) => {
    expect(resolveSolanaConnectionConfig({ environment: "devnet", rpcUrl }).rpcUrl)
      .toBe(rpcUrl);
  });

  it("rejects the official Devnet endpoint for Mainnet but permits a path containing devnet", () => {
    expect(() => resolveSolanaConnectionConfig({
      environment: "mainnet",
      rpcUrl: "https://api.devnet.solana.com",
    }, "production")).toThrow(/mainnet cannot use a devnet RPC URL/);

    expect(resolveSolanaConnectionConfig({
      environment: "mainnet",
      rpcUrl: "https://rpc.example.test/devnet",
    }, "production").rpcUrl).toBe("https://rpc.example.test/devnet");
  });

  it.each([
    ["rhozeMint", "rhozeMint is required", "bad-mint"],
    ["tokenProgramId", "tokenProgramId is required", "bad-program"],
    ["treasuryAddress", "treasuryAddress is required", "bad-treasury"],
    ["payoutAddress", "payoutAddress is required", "bad-payout"],
  ] as const)("requires valid production asset configuration: %s", (field, missingIssue, invalidValue) => {
    const productionInput = {
      ...validInput,
      environment: "mainnet",
      rpcUrl: "https://api.mainnet-beta.solana.com",
    };
    const missing = { ...productionInput, [field]: "" };
    expect(() => resolveSolanaConfig(missing, "production")).toThrow(missingIssue);
    expect(() => resolveSolanaConfig({ ...productionInput, [field]: invalidValue }, "production"))
      .toThrow(`${field} must be a valid Solana public key`);
  });

  it("rejects invalid public keys and unsupported environments", () => {
    expect(() =>
      resolveSolanaConfig({
        ...validInput,
        environment: "testnet",
        treasuryAddress: "not-a-public-key",
      }),
    ).toThrow(/environment must be "devnet" or "mainnet"/);

    expect(() =>
      resolveSolanaConfig({
        ...validInput,
        treasuryAddress: "not-a-public-key",
      }),
    ).toThrow(/treasuryAddress must be a valid Solana public key/);
  });

  it("parses feature flags and normalizes public keys", () => {
    const config = resolveSolanaConfig({
      ...validInput,
      environment: "devnet",
      solPaymentsEnabled: "true",
      rhozePaymentsEnabled: false,
      claimsEnabled: true,
      anchoringEnabled: "false",
      rhozeDecimals: "9",
    });

    expect(config).toMatchObject({
      solPaymentsEnabled: true,
      rhozePaymentsEnabled: false,
      claimsEnabled: true,
      anchoringEnabled: false,
      rhozeDecimals: 9,
    });
  });

  it("allows each payment flag to override the legacy shared flag", () => {
    expect(resolveSolanaConfig({
      ...validInput,
      solPaymentsEnabled: "true",
      rhozePaymentsEnabled: "false",
      paymentsEnabled: true,
    })).toMatchObject({
      solPaymentsEnabled: true,
      rhozePaymentsEnabled: false,
    });
  });

  it("uses the legacy shared flag when individual payment flags are absent", () => {
    expect(resolveSolanaConfig({ ...validInput, paymentsEnabled: true })).toMatchObject({
      solPaymentsEnabled: true,
      rhozePaymentsEnabled: true,
    });
  });

  it("fills safe DevNet defaults when asset fields are unset and payments are off", () => {
    expect(resolveSolanaConfig({}, "production")).toEqual({
      environment: "devnet",
      cluster: "devnet",
      rpcUrl: "https://api.devnet.solana.com",
      rhozeMint: DEVNET_RHOZE_MINT,
      tokenProgramId: SPL_TOKEN_PROGRAM_ID,
      rhozeDecimals: 6,
      treasuryAddress: DEVNET_FALLBACK_WALLET,
      payoutAddress: DEVNET_FALLBACK_WALLET,
      solPaymentsEnabled: false,
      rhozePaymentsEnabled: false,
      claimsEnabled: false,
      anchoringEnabled: false,
    });
  });

  it("keeps payments off on DevNet when the wallet fields are blank", () => {
    expect(resolveSolanaConfig({
      solPaymentsEnabled: "true",
      rhozePaymentsEnabled: "true",
      claimsEnabled: "true",
      anchoringEnabled: "true",
    }, "production")).toMatchObject({
      environment: "devnet",
      treasuryAddress: DEVNET_FALLBACK_WALLET,
      payoutAddress: DEVNET_FALLBACK_WALLET,
      solPaymentsEnabled: false,
      rhozePaymentsEnabled: false,
      claimsEnabled: false,
      anchoringEnabled: false,
    });
  });
});
