/**
 * Rhozeland money emails. Nothing here sends mail.
 * Invites and applications stay on rhozeland.com, so they are not in this file.
 */

export interface EmailDraft {
  kind: "backing-receipt" | "payout-statement";
  subject: string;
  text: string;
}

function greeting(name?: string | null): string {
  return name?.trim() ? `Hello ${name.trim()},` : "Hello,";
}

export function backingReceiptEmail(input: {
  projectTitle: string;
  sol: number;
  signature: string;
  name?: string | null;
}): EmailDraft {
  return {
    kind: "backing-receipt",
    subject: `Backing receipt for ${input.projectTitle}`,
    text: [
      greeting(input.name),
      "",
      `Your backing of ${input.sol} SOL for ${input.projectTitle} is verified on DevNet.`,
      `Signature: ${input.signature}`,
      "",
      "Test network. No real funds. Not an investment.",
    ].join("\n"),
  };
}

export function payoutStatementEmail(input: {
  projectTitle: string;
  sol: number;
  dryRun: boolean;
  name?: string | null;
}): EmailDraft {
  return {
    kind: "payout-statement",
    subject: `${input.dryRun ? "Dry run" : "Payout"} statement for ${input.projectTitle}`,
    text: [
      greeting(input.name),
      "",
      input.dryRun
        ? `This is a dry run. Your share of the ${input.projectTitle} backing pool would be ${input.sol} SOL on DevNet. No transfer was sent.`
        : `Your share of the ${input.projectTitle} backing pool is ${input.sol} SOL on DevNet.`,
      "",
      "Test network. No real funds. Not an investment.",
    ].join("\n"),
  };
}
