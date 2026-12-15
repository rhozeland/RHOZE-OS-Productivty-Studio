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

function keptText(value: unknown, fallback: string, trim: boolean): string {
  if (typeof value !== "string") return fallback;
  if (!value.trim()) return fallback;
  if (trim) return value.trim();
  return value;
}

function keptMin(value: unknown): number {
  const min = num(value);
  if (min == null) return DEFAULT_RAISE.minPledgeCad;
  if (min <= 0) return DEFAULT_RAISE.minPledgeCad;
  return min;
}

function configRow(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object") return {};
  return value as Record<string, unknown>;
}

/** Missing fields keep the default. An empty object does not wipe the agreement. */
export function parseRaiseConfig(value: unknown): RaiseConfig {
  const row = configRow(value);
  return {
    agreementVersion: keptText(row.agreementVersion, DEFAULT_RAISE.agreementVersion, true),
    agreementBody: keptText(row.agreementBody, DEFAULT_RAISE.agreementBody, false),
    sponsorBody: keptText(row.sponsorBody, DEFAULT_RAISE.sponsorBody, false),
    capCad: num(row.capCad),
    discountPercent: num(row.discountPercent),
    minPledgeCad: keptMin(row.minPledgeCad),
    eligibilityNote: keptText(row.eligibilityNote, DEFAULT_RAISE.eligibilityNote, false),
  };
}
