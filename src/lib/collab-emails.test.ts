/**
 * The money emails are copy only. Invites and applications are not RhozeOS mail.
 */
import { describe, expect, it } from "vitest";
import { backingReceiptEmail, payoutStatementEmail } from "../../supabase/functions/_shared/collab-emails.ts";

describe("collab emails", () => {
  it("writes a backing receipt without sending it", () => {
    const draft = backingReceiptEmail({ projectTitle: "Server Incognito", sol: 0.2, signature: "sig" });
    expect(draft.kind).toBe("backing-receipt");
    expect(draft.text).toMatch(/Test network/);
    expect(draft.text.toLowerCase()).not.toMatch(/investor/);
  });

  it("writes a dry-run payout statement", () => {
    const draft = payoutStatementEmail({ projectTitle: "Rhozeland $RHOZE", sol: 0.1, dryRun: true });
    expect(draft.subject).toMatch(/Dry run/);
    expect(draft.text).toMatch(/No transfer was sent/);
  });
});
