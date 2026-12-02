import { CreatorLookupError } from "./creator-lookup-error.ts";

export const PUMP_PROGRAM_ID = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const CREATE_INSTRUCTIONS = new Set(["create", "create_v2"]);

type ParsedAccount = { name?: unknown; pubkey?: unknown };

type ParsedInstruction = {
  programId?: unknown;
  instructionName?: unknown;
  decoded?: {
    args?: Record<string, unknown>;
    accounts?: ParsedAccount[];
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

function isMatchingPumpCreate(
  instruction: ParsedInstruction,
  mintAddress: string,
): boolean {
  if (instruction.programId !== PUMP_PROGRAM_ID) return false;
  if (typeof instruction.instructionName !== "string") return false;
  if (!CREATE_INSTRUCTIONS.has(instruction.instructionName)) return false;
  return getInstructionMint(instruction) === mintAddress;
}

export function getMatchingInstructionCreator(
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
