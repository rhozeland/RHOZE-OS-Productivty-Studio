import {
  CREATE_INSTRUCTIONS,
  CreatorLookupError,
  extractCreatorWallet,
  PUMP_PROGRAM_ID,
} from "./helius-pump-creator-parser.ts";

export { CreatorLookupError };

const HELIUS_SCAN_URL =
  "https://mainnet.helius-rpc.com/v1/parsed-events/scan";

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object") return false;
  if (value === null) return false;
  return !Array.isArray(value);
}

export async function getHeliusPumpCreatorWallet(
  mintAddress: string,
  apiKey: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const url = new URL(HELIUS_SCAN_URL);
  url.searchParams.set("api-key", apiKey);

  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: mintAddress,
        match: {
          programs: [{
            programId: PUMP_PROGRAM_ID,
            instructions: [...CREATE_INSTRUCTIONS],
          }],
        },
        sortOrder: "asc",
        limit: 1,
        budget: { maxScannedTransactions: 10_000 },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new CreatorLookupError(
      "unavailable",
      error instanceof Error ? error.message : "Helius request failed.",
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new CreatorLookupError(
      "unavailable",
      `Helius returned HTTP ${response.status}.`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned invalid JSON.",
    );
  }

  if (!isRecord(payload)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned an incomplete scan result.",
    );
  }
  if (!isRecord(payload.scan)) {
    throw new CreatorLookupError(
      "invalid_response",
      "Helius returned an incomplete scan result.",
    );
  }

  const creatorWallet = extractCreatorWallet(payload.data, mintAddress);
  if (creatorWallet) return creatorWallet;

  if (payload.scan.stoppedOn !== "windowEnd") {
    throw new CreatorLookupError(
      "incomplete",
      "Helius did not finish searching this mint's creation history.",
    );
  }
  if (payload.paginationToken) {
    throw new CreatorLookupError(
      "incomplete",
      "Helius did not finish searching this mint's creation history.",
    );
  }

  throw new CreatorLookupError(
    "not_found",
    "Helius found no successful Pump.fun creation transaction for this mint.",
  );
}
