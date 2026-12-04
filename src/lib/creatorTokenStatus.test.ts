import { describe, expect, it } from "vitest";
import { getCreatorTokenStatus } from "./creatorTokenStatus";

describe("getCreatorTokenStatus", () => {
  it("keeps an approved primary ahead of historical rejected submissions", () => {
    expect(getCreatorTokenStatus([
      {
        mint_address: "old-rejected-mint",
        ticker: "OLD",
        status: "rejected",
        is_primary: false,
        reject_reason: "Historical rejection",
      },
      {
        mint_address: "current-approved-mint",
        ticker: "LIVE",
        status: "approved",
        is_primary: true,
        reject_reason: null,
      },
    ])).toMatchObject({
      token_submission_status: "approved",
      token_mint_address: "current-approved-mint",
    });
  });
});
