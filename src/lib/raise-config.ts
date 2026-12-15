/**
 * The words and numbers a lawyer may change later.
 * Studio saves them on the pitch. The page uses these defaults until then.
 */
import { AGREEMENT_V2 } from "@/lib/pitch-status";

export type RaiseConfig = {
  agreementVersion: string;
  agreementBody: string;
  sponsorBody: string;
  capCad: number | null;
  discountPercent: number | null;
  minPledgeCad: number;
  eligibilityNote: string;
};

export const DEFAULT_RAISE: RaiseConfig = {
  agreementVersion: "v2",
  agreementBody: AGREEMENT_V2,
  sponsorBody: "A sponsorship request does not charge a card. When it is accepted, Square emails an invoice for the package. A brand package is not equity and it is not a security.",
  capCad: null,
  discountPercent: null,
  minPledgeCad: 1,
  eligibilityNote: "Accredited investor: income over $200,000, or $300,000 with a spouse, or net financial assets over $1 million, or net assets over $5 million. Or a friend, family member, or close business associate of Michael Lé, with the relationship named. Anyone else can join the interest list. No money is taken on this form.",
};

function num(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/** Missing fields keep the default. An empty object does not wipe the agreement. */
export function parseRaiseConfig(value: unknown): RaiseConfig {
  const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const version = typeof row.agreementVersion === "string" && row.agreementVersion.trim() ? row.agreementVersion.trim() : DEFAULT_RAISE.agreementVersion;
  const body = typeof row.agreementBody === "string" && row.agreementBody.trim() ? row.agreementBody : DEFAULT_RAISE.agreementBody;
  const sponsor = typeof row.sponsorBody === "string" && row.sponsorBody.trim() ? row.sponsorBody : DEFAULT_RAISE.sponsorBody;
  const note = typeof row.eligibilityNote === "string" && row.eligibilityNote.trim() ? row.eligibilityNote : DEFAULT_RAISE.eligibilityNote;
  const min = num(row.minPledgeCad);
  return {
    agreementVersion: version,
    agreementBody: body,
    sponsorBody: sponsor,
    capCad: num(row.capCad),
    discountPercent: num(row.discountPercent),
    minPledgeCad: min != null && min > 0 ? min : DEFAULT_RAISE.minPledgeCad,
    eligibilityNote: note,
  };
}
