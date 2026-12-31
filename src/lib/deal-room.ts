/**
 * The deal room shape. House pitches fill it from facts already on file.
 * A later dealroom.json or a Studio save can replace any field. Empty blocks stay hidden.
 */
import { COZAL_PACKAGES, FUS_PACKAGES, houseCast, houseTrack, HOUSE_MILESTONES, type TrackWork } from "@/lib/pitch-demos";
import type { PitchRow } from "@/lib/pitch-db";
import { BACKING_CLOSED_COPY } from "@/lib/pitch-seller";

export type DealDoor = "fans" | "brands" | "investors";

/** Public doors. Investors stay in the data model and stay off the tabs. */
export const PUBLIC_DEAL_DOORS: { id: Exclude<DealDoor, "investors">; label: string }[] = [
  { id: "fans", label: "Fans" },
  { id: "brands", label: "Brands" },
];

export type SourcedNumber = {
  label: string;
  value: string;
  source: string;
  asOf?: string;
  url?: string;
  caseStudy?: string;
  verified?: boolean;
  selfReported?: boolean;
};

export type DealPackage = { name: string; price: string; deliverables: string[] };
export type DealPerson = { name: string; role: string; bio: string };
export type DealFaq = { q: string; a: string };

export type DealContent = {
  tagline: string;
  overview: string;
  fans: { story: string; rewards: { name: string; min_cad: number; description: string }[]; refund_note: string };
  brands: {
    audience: string;
    reach: SourcedNumber[];
    deliverables: string[];
    packages: DealPackage[];
    timeline: string;
    past_brand_work: { title: string; url: string; detail?: string }[];
    media_kit_points: string[];
  };
  investors: {
    opportunity: string;
    business_model: string;
    traction: SourcedNumber[];
    use_of_funds: { label: string; amount_cad: number }[];
    milestones: { title: string; detail?: string }[];
    team: DealPerson[];
    risks: string[];
    terms_note: string;
  };
  faq: DealFaq[];
  sources: { label: string; note: string }[];
};

export function doorFromQuery(value: string | null): DealDoor {
  // Old investor links land on Fans so a shared URL still opens a real door.
  if (value === "brands") return "brands";
  return "fans";
}

export function hasText(value: string | null | undefined): boolean {
  return !!value && value.trim().length > 0;
}

function sourced(work: TrackWork): SourcedNumber | null {
  const count = work.views ?? work.impressions;
  if (count == null && !work.detail) return null;
  const kind = work.views != null ? "views" : work.impressions != null ? "impressions" : "";
  return {
    label: work.title,
    value: count == null ? "" : `${count.toLocaleString("en-CA")} ${kind}`.trim(),
    source: work.source,
    asOf: work.as_of,
    url: work.url,
    caseStudy: work.case_study,
  };
}

function packagesFor(pitchId: string): DealPackage[] {
  const rows = pitchId.startsWith("33333333") ? COZAL_PACKAGES : pitchId.startsWith("66666666") ? FUS_PACKAGES : [];
  return rows.map((item) => ({
    name: item.name,
    price: item.amount_cad > 0 ? String(item.amount_cad) : "Custom quote",
    deliverables: item.deliverables,
  }));
}

function orEmpty(value: string | null | undefined): string {
  if (!value) return "";
  return value;
}

function fundedMiles(pitchId: string) {
  return HOUSE_MILESTONES.filter((item) => item.pitch_id === pitchId).flatMap((item) => {
    if (!item.amount_cad) return [];
    if (item.amount_cad <= 0) return [];
    return [{ label: item.phase, amount_cad: item.amount_cad }];
  });
}

function pastWork(track: SourcedNumber[]) {
  return track.flatMap((item) => {
    if (!item.caseStudy) return [];
    return [{ title: item.label, url: item.caseStudy, detail: "Produced with Rhozeland" }];
  });
}

/** FAQ shown while fans can pledge. Live open pitches keep this wording. */
export const LIVE_DEAL_FAQ: DealFaq[] = [
  { q: "What if the goal is missed?", a: "Fan pledges are fully refunded." },
  { q: "Is a fan pledge an investment?", a: "No. It is not equity and it is not a promise of returns." },
  { q: "When does a brand pay?", a: "A request does not charge a card. Square emails an invoice only after the request is accepted." },
];

/** FAQ for a draft or a pitch whose backing is closed. No pledges, refunds, or invoices. */
export const CLOSED_DEAL_FAQ: DealFaq[] = [
  { q: "Is this pitch open for backing?", a: BACKING_CLOSED_COPY },
];

/** Pick the FAQ that matches whether fans can pledge right now. */
export function dealFaqFor(backingOpen: boolean): DealFaq[] {
  return backingOpen ? LIVE_DEAL_FAQ : CLOSED_DEAL_FAQ;
}

/** Built only from the pitch row and the house facts. Nothing is guessed. */
export function dealContentFor(pitch: PitchRow, backingOpen = pitch.status !== "draft"): DealContent {
  const track = houseTrack(pitch.id).map(sourced).filter((item): item is SourcedNumber => !!item);
  const miles = HOUSE_MILESTONES.filter((item) => item.pitch_id === pitch.id);
  const funds = fundedMiles(pitch.id);
  const past = pastWork(track);
  return {
    tagline: pitch.summary,
    overview: orEmpty(pitch.story),
    fans: {
      story: orEmpty(pitch.story),
      rewards: pitch.rewards,
      // Hide refund language until backing is actually open.
      refund_note: backingOpen ? "If the goal isn't met, you're fully refunded." : BACKING_CLOSED_COPY,
    },
    brands: {
      audience: orEmpty(pitch.cultural_context),
      reach: track,
      deliverables: packagesFor(pitch.id).flatMap((item) => item.deliverables).slice(0, 6),
      packages: packagesFor(pitch.id),
      timeline: miles.map((item) => item.phase).join(". "),
      past_brand_work: past,
      media_kit_points: past.length ? ["Case studies on rhozeland.com", "Counts labeled with their source"] : [],
    },
    investors: {
      opportunity: pitch.summary,
      business_model: orEmpty(pitch.contribution),
      traction: track,
      use_of_funds: funds,
      milestones: miles.map((item) => ({ title: item.phase, detail: item.title })),
      team: houseCast(pitch.id),
      risks: [backingOpen
        ? "If the goal is missed, fan pledges are refunded. A brand invoice is not sent until the request is accepted."
        : BACKING_CLOSED_COPY],
      terms_note: "Investment terms are a commitment until a lawyer reviews them. No money is taken on the interest or commitment form.",
    },
    faq: dealFaqFor(backingOpen),
    sources: track.map((item) => ({ label: item.label, note: [item.source, item.asOf].filter(Boolean).join(", ") })),
  };
}

export type PublishDraft = {
  cover: string;
  story: string;
  goal: string;
  deadline: string;
  socials: { verified?: boolean }[];
  pastWork: { url: string }[];
  fundsTotal?: number;
};

// A pasted picture or a temporary browser preview does not count as a saved cover.
function coverMissing(cover: string): boolean {
  const value = cover.trim();
  if (!value) return true;
  if (value.startsWith("data:")) return true;
  if (value.startsWith("blob:")) return true;
  return false;
}

function fundsMissing(total?: number): boolean {
  if (total == null) return false;
  return total !== 100;
}

function proofMissing(draft: PublishDraft): boolean {
  if (draft.socials.some((item) => item.verified)) return false;
  return !draft.pastWork.some((item) => item.url.trim());
}

/** A pitch can go public only with a cover, a story, a goal, a deadline, a full fund split, and one proof link. */
export function missingToPublish(draft: PublishDraft): string[] {
  const missing: string[] = [];
  if (coverMissing(draft.cover)) missing.push("A cover image");
  if (!draft.story.trim()) missing.push("A story");
  if (!(Number(draft.goal) > 0)) missing.push("A goal in CAD");
  if (!draft.deadline.trim()) missing.push("A deadline");
  if (fundsMissing(draft.fundsTotal)) missing.push("A fund split that adds up to 100");
  if (proofMissing(draft)) missing.push("A verified social or a past-work link");
  return missing;
}
