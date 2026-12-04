export type CreatorTokenStatusRow = {
  mint_address: string;
  ticker: string | null;
  status: "pending" | "approved" | "rejected";
  is_primary: boolean;
  reject_reason: string | null;
};

export function getCreatorTokenStatus(tokens: CreatorTokenStatusRow[]) {
  const pending = tokens.find((token) => token.status === "pending");
  const primary = tokens.find((token) => token.status === "approved" && token.is_primary);
  const approved = tokens.find((token) => token.status === "approved");
  const rejected = tokens.find((token) => token.status === "rejected");

  return {
    token_submission_status: pending ? "pending" as const
      : approved ? "approved" as const
      : rejected ? "rejected" as const
      : "none" as const,
    token_mint_address_pending: pending?.mint_address ?? null,
    token_ticker_pending: pending?.ticker ?? null,
    token_review_note: rejected?.reject_reason ?? null,
    token_mint_address: primary?.mint_address ?? null,
  };
}
