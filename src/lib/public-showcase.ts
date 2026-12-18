/**
 * Public campaign cards derived from the verified Dec 12 dataset.
 * Numbers stay in rhozeland-projects.ts. This file only shapes labels.
 */
import { SHOWCASE_PROJECTS } from "@/lib/rhozeland-projects";

export type RhozelandCampaign = {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  href: string;
  status: string;
  accent: string;
  image: string | null;
  solscan: string | null;
  /** Parallax depth. Nearer cards stay sharp; farther cards soften. */
  depth: number;
};

const ACCENTS = ["#F24CAE", "#7CD5F0", "#F78D11", "#70CDA9", "#C4B5FD"];

export const RHOZELAND_CAMPAIGNS: RhozelandCampaign[] = SHOWCASE_PROJECTS.map((project, index) => ({
  id: project.id,
  title: project.name,
  kicker: project.hasToken ? "On-chain" : "Pitch ready",
  summary: project.oneLiner,
  href: `/project/${project.id}`,
  status: project.lastTrade ? `Last trade ${project.lastTrade}` : project.badge,
  accent: ACCENTS[index % ACCENTS.length],
  image: project.image,
  solscan: project.solscan,
  depth: 1 - index * 0.12,
}));

/** Strip a trailing ticker so a project title never carries one. */
export function displayTitle(title: string): string {
  return title.replace(/\s+\$[A-Za-z][A-Za-z0-9]*/g, "").replace(/\s{2,}/g, " ").trim();
}

/** The studio loyalty coin is not a pitch. */
export function isStudioCoinCampaign(title: string): boolean {
  const name = displayTitle(title).toLowerCase();
  return name === "rhozeland" || name === "rhoze";
}

/** Names that must never appear on a public Rhozeland surface. */
// Ooak is not on RhozeOS. Hide the name if an old row still carries it.
const BLOCKED_PUBLIC_COPY =
  /summer daydream|night market|palapa|saunoa|indol[eé]stic|toronto academy|\bemc\b|steelo|annabelle|pump\.fun|\$indo|\bindo\b|creative studio|young\s*\$?\s*teelo|\booak\b/i;

export function isBlockedPublicCopy(value: string | null | undefined): boolean {
  return BLOCKED_PUBLIC_COPY.test(value ?? "");
}

/** Public pitch lines. Part 1 and Part 2 stay off the page. The house is a content house. */
export function publicHouseLine(value: string): string {
  const kept = value
    .split(/(?<=\.)\s+/)
    .filter((sentence) => !/\bPart\s*[12]\b/i.test(sentence));
  const stripped = kept.join(" ").replace(/\s+/g, " ").trim();
  return stripped.replace(/the toronto creative house/gi, "Toronto content house");
}

/** A profile name that must not be printed. The project name stands in. */
export function publicPersonName(name: string, fallback: string): string {
  const clean = name.trim();
  if (!clean || isBlockedPublicCopy(clean)) return fallback;
  return clean;
}

/** Label for the follow pill. Following wins over a follow-back prompt. */
export function followPillLabel(following: boolean, followsYou: boolean): string {
  if (following) return "Following";
  return followsYou ? "Follow back" : "Follow";
}

const AMOUNT_KEY = "rhoze-devnet-amount";

/** Shared DevNet backing amount so the hub stepper and the desk match. */
export function readDevnetAmount(fallback = "25"): string {
  if (typeof sessionStorage === "undefined") return fallback;
  const raw = sessionStorage.getItem(AMOUNT_KEY) ?? fallback;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount > 0 ? String(amount) : fallback;
}

export function writeDevnetAmount(value: string) {
  if (typeof sessionStorage === "undefined") return;
  const amount = Number(value);
  if (Number.isFinite(amount) && amount > 0) sessionStorage.setItem(AMOUNT_KEY, String(amount));
}
