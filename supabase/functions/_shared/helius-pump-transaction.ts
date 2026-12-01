import { CreatorLookupError } from "./creator-lookup-error.ts";

export type ParsedInstruction = {
  programId?: unknown;
  instructionName?: unknown;
  decoded?: {
    args?: Record<string, unknown>;
    accounts?: { name?: unknown; pubkey?: unknown }[];
  };
};

type ParsedTransactionResult = {
  parserStatus?: unknown;
  parsed?: {
    transactionStatus?: unknown;
    instructions?: ParsedInstruction[];
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

export function getSuccessfulInstructions(value: unknown): ParsedInstruction[] {
  const result = requireParsedTransaction(value);
  assertSuccessfulTransaction(result);
  return getTransactionInstructions(result);
}
