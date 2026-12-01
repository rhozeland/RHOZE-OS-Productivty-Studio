export const PUMP_PROGRAM_ID = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const CREATE_INSTRUCTIONS = new Set(["create", "create_v2"]);

type CreatorLookupErrorCode =
  | "not_found"
  | "incomplete"
  | "invalid_response"
  | "unavailable";

export class CreatorLookupError extends Error {
  constructor(readonly code: CreatorLookupErrorCode, message: string) {
    super(message);
    this.name = "CreatorLookupError";
  }
}

type ParsedInstruction = {
  programId?: unknown;
  instructionName?: unknown;
  decoded?: {
    args?: Record<string, unknown>;
    accounts?: ParsedAccount[];
  };
};

type ParsedAccount = { name?: unknown; pubkey?: unknown };

type ParsedTransactionResult = {
  parserStatus?: unknown;
  parsed?: {
    transactionStatus?: unknown;
    instructions?: ParsedInstruction[];
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object") return false;
  if (value === null) return false;
  return !Array.isArray(value);
}

function getAccount(
  accounts: ParsedAccount[] | undefined,
  name: string,
): string | null {
  if (!Array.isArray(accounts)) return null;
  const account = accounts.find(
    (candidate) =>
      isRecord(candidate) &&
      candidate.name === name &&
      typeof candidate.pubkey === "string",
  );
  return account && typeof account.pubkey === "string" ? account.pubkey : null;
}

function getInstructionMint(instruction: ParsedInstruction): string | null {
  return getAccount(instruction.decoded?.accounts, "mint");
}

function getInstructionCreator(instruction: ParsedInstruction): string | null {
  const creatorArg = instruction.decoded?.args?.creator;
  if (typeof creatorArg === "string") return creatorArg;

  return getAccount(instruction.decoded?.accounts, "creator") ??
    getAccount(instruction.decoded?.accounts, "user");
}

function requireParsedTransaction(value: unknown): ParsedTransactionResult {
  if (!isRecord(value)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned an invalid transaction result.",
    );
  }

  const result = value as ParsedTransactionResult;
  if (!isRecord(result.parsed)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius could not verify a Pump.fun creation transaction.",
    );
  }
  return result;
}

function assertSuccessfulTransaction(result: ParsedTransactionResult): void {
  if (
    result.parserStatus !== "OK" ||
    result.parsed?.transactionStatus !== "OK"
  ) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius could not verify a Pump.fun creation transaction.",
    );
  }
}

function getTransactionInstructions(
  result: ParsedTransactionResult,
): ParsedInstruction[] {
  const instructions = result.parsed?.instructions;
  if (!Array.isArray(instructions)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned no decoded transaction instructions.",
    );
  }
  return instructions;
}

function getSuccessfulInstructions(value: unknown): ParsedInstruction[] {
  const result = requireParsedTransaction(value);
  assertSuccessfulTransaction(result);
  return getTransactionInstructions(result);
}

function isMatchingPumpCreate(
  instruction: ParsedInstruction,
  mintAddress: string,
): boolean {
  if (instruction.programId !== PUMP_PROGRAM_ID) return false;
  if (typeof instruction.instructionName !== "string") return false;
  if (!CREATE_INSTRUCTIONS.has(instruction.instructionName)) return false;
  return getInstructionMint(instruction) === mintAddress;
}

function getMatchingInstructionCreator(
  value: unknown,
  mintAddress: string,
): string | null {
  if (!isRecord(value)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned an invalid decoded instruction.",
    );
  }

  const instruction = value as ParsedInstruction;
  if (!isMatchingPumpCreate(instruction, mintAddress)) return null;

  const creator = getInstructionCreator(instruction);
  if (!creator) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius did not identify the creator in the Pump.fun creation instruction.",
    );
  }
  return creator;
}

export function extractCreatorWallet(
  data: unknown,
  mintAddress: string,
): string | null {
  if (!Array.isArray(data)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned an invalid scan result.",
    );
  }

  const creatorWallets = new Set<string>();
  for (const resultValue of data) {
    for (const instruction of getSuccessfulInstructions(resultValue)) {
      const creator = getMatchingInstructionCreator(instruction, mintAddress);
      if (creator) creatorWallets.add(creator);
    }
  }

  if (creatorWallets.size > 1) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned conflicting creator wallets for this mint.",
    );
  }
  return creatorWallets.values().next().value ?? null;
}
