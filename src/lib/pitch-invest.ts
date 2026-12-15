/**
 * Ontario NI 45-106 path. No money moves on this form.
 * A lawyer should review the templates. The form does not wait on that review.
 */

export const INVEST_ACK_VERSION = "ni-45-106-ack-v1";

export type InvestPath = "accredited" | "ffba" | "interest";

export type AccreditedTest = "income" | "spouse" | "financial" | "net";

export function instrumentForSlug(slug: string): "safe" | "revenue" {
  return slug === "rhozeland-house" ? "safe" : "revenue";
}

export function instrumentLabel(kind: "safe" | "revenue"): string {
  if (kind === "safe") return "SAFE in Rhozeland Manifesto Design Inc.";
  return "A revenue-participation agreement for this project.";
}

/** Anyone who is not accredited and not a named friend, family, or close associate stays on the interest list. */
export function investPath(input: { accredited: boolean; ffba: boolean }): InvestPath {
  if (input.accredited) return "accredited";
  if (input.ffba) return "ffba";
  return "interest";
}

export function acknowledgement(path: InvestPath, instrument: string): string {
  if (path === "interest") {
    return "This is a request to hear more. It is not an offer of securities and no money is taken.";
  }
  const who = path === "accredited"
    ? "I confirm I meet an accredited investor test: income over $200,000, or $300,000 with my spouse, or net financial assets over $1 million, or net assets over $5 million."
    : "I confirm I am a friend, a family member, or a close business associate of Michael Lé, and I have named that relationship.";
  return `${who}

I have read that this is ${instrument}

I understand I can lose the money I commit. This is not a bank deposit and it is not a promise of profit.

No card is charged on this form. Payment is a Square invoice only after Michael Lé countersigns.

Risk acknowledgement ${INVEST_ACK_VERSION}.`;
}
