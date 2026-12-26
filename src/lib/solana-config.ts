import { PublicKey, clusterApiUrl } from "@solana/web3.js";

export type SolanaEnvironment = "devnet" | "mainnet";
export type SolanaCluster = "devnet" | "mainnet-beta";

export interface SolanaConfig {
  environment: SolanaEnvironment;
  cluster: SolanaCluster;
  rpcUrl: string;
  rhozeMint: string;
  tokenProgramId: string;
  rhozeDecimals: number;
  treasuryAddress: string;
  payoutAddress: string;
  solPaymentsEnabled: boolean;
  rhozePaymentsEnabled: boolean;
  claimsEnabled: boolean;
  anchoringEnabled: boolean;
}

export interface SolanaConfigInput {
  environment?: string;
  rpcUrl?: string;
  rhozeMint?: string;
  tokenProgramId?: string;
  rhozeDecimals?: string | number;
  treasuryAddress?: string;
  payoutAddress?: string;
  solPaymentsEnabled?: string | boolean;
  rhozePaymentsEnabled?: string | boolean;
  paymentsEnabled?: string | boolean;
  claimsEnabled?: string | boolean;
  anchoringEnabled?: string | boolean;
}

export interface SolanaConnectionConfig {
  environment: SolanaEnvironment;
  cluster: SolanaCluster;
  rpcUrl: string;
}

export class SolanaConfigError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid Solana configuration: ${issues.join("; ")}`);
    this.name = "SolanaConfigError";
    this.issues = issues;
  }
}

/**
 * Safe DevNet fills used only when a field is blank.
 * The mint is the public $RHOZE mint. The program id is the standard SPL
 * Token program. The wallet is the public Backer desk treasury. Payments,
 * claims, and anchoring stay off, so these addresses are never a send target
 * unless a caller turns a feature on and supplies its own keys.
 */
export const DEVNET_RHOZE_MINT = "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump";
export const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const DEVNET_FALLBACK_WALLET = "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";

const blank = (value: string | undefined) => !value?.trim();

/** Use the DevNet fill when the field was left empty and the fill is allowed. */
const fillBlank = (value: string | undefined, fallback: string, allow: boolean) =>
  blank(value) && allow ? fallback : value;

const PRODUCTION_ENVIRONMENT: SolanaEnvironment = "mainnet";

/** Accept mainnet-beta as the public Solana name for mainnet. */
const normalizeEnvironment = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  if (trimmed === "mainnet-beta") return PRODUCTION_ENVIRONMENT;
  return trimmed;
};

const isSolanaEnvironment = (
  value: string | undefined,
): value is SolanaEnvironment =>
  value === "devnet" || value === PRODUCTION_ENVIRONMENT;

const parseBoolean = (
  value: string | boolean | undefined,
  defaultValue: boolean,
): boolean => {
  if (typeof value === "boolean") return value;
  if (value === undefined || value.trim() === "") return defaultValue;
  return value.toLowerCase() === "true";
};

const parsePublicKey = (
  value: string | undefined,
  fieldName: string,
  issues: string[],
): string => {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    issues.push(`${fieldName} is required`);
    return "";
  }

  try {
    return new PublicKey(trimmed).toBase58();
  } catch {
    issues.push(`${fieldName} must be a valid Solana public key`);
    return trimmed;
  }
};

const defaultEnvironment = (_mode: string): SolanaEnvironment => "devnet";

const OFFICIAL_RPC_HOSTS = {
  devnet: new Set(["api.devnet.solana.com"]),
  mainnet: new Set(["api.mainnet-beta.solana.com", "api.mainnet.solana.com"]),
};

const usesOfficialClusterHost = (rpcUrl: string, cluster: SolanaEnvironment) => {
  try {
    return OFFICIAL_RPC_HOSTS[cluster].has(new URL(rpcUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
};

const resolveEnvironment = (
  value: string | undefined,
  mode: string,
  issues: string[],
): SolanaEnvironment => {
  const environment = normalizeEnvironment(value) || defaultEnvironment(mode);
  if (!isSolanaEnvironment(environment)) {
    issues.push('environment must be "devnet" or "mainnet"');
    return "devnet";
  }

  return environment;
};

const validateRpcEnvironment = (
  rpcUrl: string,
  environment: SolanaEnvironment,
  issues: string[],
) => {
  if (environment === "devnet" && usesOfficialClusterHost(rpcUrl, "mainnet")) {
    issues.push("devnet cannot use a mainnet RPC URL");
  }
  if (environment === PRODUCTION_ENVIRONMENT && usesOfficialClusterHost(rpcUrl, "devnet")) {
    issues.push("mainnet cannot use a devnet RPC URL");
  }
}

export const resolveSolanaConnectionConfig = (
  input: Pick<SolanaConfigInput, "environment" | "rpcUrl">,
  mode = "development",
): SolanaConnectionConfig => {
  const issues: string[] = [];
  const resolvedEnvironment = resolveEnvironment(input.environment, mode, issues);
  const cluster: SolanaCluster =
    resolvedEnvironment === PRODUCTION_ENVIRONMENT ? "mainnet-beta" : "devnet";
  const configuredRpcUrl = input.rpcUrl?.trim();
  const defaultedToDevnet = !input.environment?.trim();
  const rpcUrl =
    defaultedToDevnet && configuredRpcUrl && usesOfficialClusterHost(configuredRpcUrl, "mainnet")
      ? clusterApiUrl("devnet")
      : configuredRpcUrl || clusterApiUrl(cluster);

  validateRpcEnvironment(rpcUrl, resolvedEnvironment, issues);
  if (resolvedEnvironment === PRODUCTION_ENVIRONMENT && !input.rpcUrl?.trim()) {
    issues.push("mainnet requires an explicit rpcUrl");
  }

  if (issues.length > 0) {
    throw new SolanaConfigError(issues);
  }

  return { environment: resolvedEnvironment, cluster, rpcUrl };
};

export const resolveSolanaConfig = (
  input: SolanaConfigInput,
  mode = "development",
): SolanaConfig => {
  const connectionConfig = resolveSolanaConnectionConfig(input, mode);
  const issues: string[] = [];
  const { environment: resolvedEnvironment, cluster, rpcUrl } = connectionConfig;

  // Blank DevNet installs (calendar, booking, every route) must render.
  // If a wallet was left empty, payments, claims, and anchoring stay off so
  // a placeholder address is never a send target.
  const onDevnet = resolvedEnvironment === "devnet";
  const treasuryBlank = blank(input.treasuryAddress);
  const payoutBlank = blank(input.payoutAddress);
  const usingPlaceholderWallet = onDevnet && (treasuryBlank || payoutBlank);

  const rhozeMint = parsePublicKey(
    fillBlank(input.rhozeMint, DEVNET_RHOZE_MINT, onDevnet),
    "rhozeMint",
    issues,
  );
  const tokenProgramId = parsePublicKey(
    fillBlank(input.tokenProgramId, SPL_TOKEN_PROGRAM_ID, onDevnet),
    "tokenProgramId",
    issues,
  );
  const treasuryAddress = parsePublicKey(
    fillBlank(input.treasuryAddress, DEVNET_FALLBACK_WALLET, onDevnet),
    "treasuryAddress",
    issues,
  );
  const payoutAddress = parsePublicKey(
    fillBlank(input.payoutAddress, DEVNET_FALLBACK_WALLET, onDevnet),
    "payoutAddress",
    issues,
  );

  const rhozeDecimals = Number(input.rhozeDecimals ?? 6);
  if (
    !Number.isInteger(rhozeDecimals) ||
    rhozeDecimals < 0 ||
    rhozeDecimals > 18
  ) {
    issues.push("rhozeDecimals must be an integer between 0 and 18");
  }

  if (issues.length > 0) {
    throw new SolanaConfigError(issues);
  }

  return {
    environment: resolvedEnvironment,
    cluster,
    rpcUrl,
    rhozeMint,
    tokenProgramId,
    rhozeDecimals,
    treasuryAddress,
    payoutAddress,
    solPaymentsEnabled: usingPlaceholderWallet
      ? false
      : parseBoolean(input.solPaymentsEnabled, parseBoolean(input.paymentsEnabled, false)),
    rhozePaymentsEnabled: usingPlaceholderWallet
      ? false
      : parseBoolean(input.rhozePaymentsEnabled, parseBoolean(input.paymentsEnabled, false)),
    claimsEnabled: usingPlaceholderWallet ? false : parseBoolean(input.claimsEnabled, false),
    anchoringEnabled: usingPlaceholderWallet ? false : parseBoolean(input.anchoringEnabled, false),
  };
};

export const getSolanaConfig = (): SolanaConfig =>
  resolveSolanaConfig(
    {
      environment: import.meta.env.VITE_SOLANA_ENV,
      rpcUrl: import.meta.env.VITE_SOLANA_RPC_URL,
      rhozeMint: import.meta.env.VITE_SOLANA_RHOZE_MINT,
      tokenProgramId: import.meta.env.VITE_SOLANA_TOKEN_PROGRAM_ID,
      rhozeDecimals: import.meta.env.VITE_SOLANA_RHOZE_DECIMALS,
      treasuryAddress: import.meta.env.VITE_SOLANA_TREASURY_WALLET,
      payoutAddress: import.meta.env.VITE_SOLANA_PAYOUT_WALLET,
      solPaymentsEnabled: import.meta.env.VITE_SOLANA_SOL_PAYMENTS_ENABLED,
      rhozePaymentsEnabled: import.meta.env.VITE_SOLANA_RHOZE_PAYMENTS_ENABLED,
      paymentsEnabled: import.meta.env.VITE_SOLANA_PAYMENTS_ENABLED,
      claimsEnabled: import.meta.env.VITE_SOLANA_CLAIMS_ENABLED,
      anchoringEnabled: import.meta.env.VITE_SOLANA_ANCHORING_ENABLED,
    },
    import.meta.env.MODE,
  );

export const getSolanaConnectionConfig = (): SolanaConnectionConfig =>
  resolveSolanaConnectionConfig(
    {
      environment: import.meta.env.VITE_SOLANA_ENV,
      rpcUrl: import.meta.env.VITE_SOLANA_RPC_URL,
    },
    import.meta.env.MODE,
  );
