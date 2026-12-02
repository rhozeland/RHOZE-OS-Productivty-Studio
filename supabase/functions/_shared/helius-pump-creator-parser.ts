import { CreatorLookupError } from "./creator-lookup-error.ts";
import {
  getSuccessfulInstructions,
  type ParsedInstruction,
} from "./helius-pump-transaction.ts";
import {
  CREATE_INSTRUCTIONS,
  getMatchingInstructionCreator,
  PUMP_PROGRAM_ID,
} from "./helius-pump-instruction.ts";

export { CreatorLookupError };
export { CREATE_INSTRUCTIONS, PUMP_PROGRAM_ID };

function collectCreatorWallets(
  results: unknown[],
  mintAddress: string,
): Set<string> {
  const creatorWallets = new Set<string>();
  for (const result of results) {
    for (const instruction of getSuccessfulInstructions(result)) {
      const creator = getMatchingInstructionCreator(instruction, mintAddress);
      if (creator) creatorWallets.add(creator);
    }
  }
  return creatorWallets;
}

function resolveCreatorWallet(creatorWallets: Set<string>): string | null {
  if (creatorWallets.size > 1) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned conflicting creator wallets for this mint.",
    );
  }
  return creatorWallets.values().next().value ?? null;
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
  return resolveCreatorWallet(collectCreatorWallets(data, mintAddress));
}
