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
  /** Parallax depth. Nearer cards stay sharp; farther cards soften. */
  depth: number;
};

const ACCENTS = ["#F24CAE", "#7CD5F0", "#F78D11", "#70CDA9", "#FAE704"];

export const RHOZELAND_CAMPAIGNS: RhozelandCampaign[] = SHOWCASE_PROJECTS.map((project, index) => ({
  id: project.id,
  title: project.symbol ? `${project.name} ${project.symbol}` : project.name,
  kicker: project.badge,
  summary: project.oneLiner,
  href: `/project/${project.id}`,
  status: project.lastTrade ? `Last trade ${project.lastTrade}` : project.badge,
  accent: ACCENTS[index % ACCENTS.length],
  depth: 1 - index * 0.12,
}));

/** Names that must never appear on a public Rhozeland surface. */
const BLOCKED_PUBLIC_COPY =
  /summer daydream|night market|palapa|saunoa|indol[eé]stic|toronto academy|\bemc\b|steelo|annabelle|pump\.fun|\$indo|\bindo\b|creative studio|young\s*\$?\s*teelo/i;

export function isBlockedPublicCopy(value: string | null | undefined): boolean {
  return BLOCKED_PUBLIC_COPY.test(value ?? "");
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
