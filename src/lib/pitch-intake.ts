/**
 * Pitch intake rules. A pitch is stored on the existing projects row:
 * the one-line summary is the description, the backer note is scope_of_work,
 * and the goal, deadline, rewards, and file names ride in columns and tags
 * the Pitch Room already reads. Nothing here creates a token.
 */
import { formatCad } from "@/lib/backer-format";

export const PITCH_CATEGORIES = [
  { key: "music", label: "Music" },
  { key: "film", label: "Film" },
  { key: "event", label: "Event" },
  { key: "brand", label: "Brand" },
  { key: "product", label: "Product" },
  { key: "other", label: "Other" },
] as const;

export type PitchCategory = (typeof PITCH_CATEGORIES)[number]["key"];

export const PITCH_REWARDS = [
  { key: "perks", label: "Perks" },
  { key: "early_access", label: "Early access" },
  { key: "products", label: "Products" },
  { key: "credit", label: "Credits" },
] as const;

export type PitchRewardKey = (typeof PITCH_REWARDS)[number]["key"];

export interface PitchReward {
  key: string;
  label: string;
  pct?: number;
}

export interface PitchOffer {
  category: string | null;
  categoryLabel: string | null;
  deadline: string | null;
  rewards: PitchReward[];
  note: string;
  tokenizeLater: boolean;
  files: string[];
}

export interface PitchDraft {
  title: string;
  summary: string;
  category: string;
  goal: string;
  deadline: string;
  rewards: string[];
  revenueSharePct: string;
  note: string;
  tokenizeLater: boolean;
  rewardTiers: { name: string; minCad: string; description: string }[];
  sponsorPackages: { name: string; amountCad: string; deliverables: string }[];
  investorOpen: boolean;
}

const PREFILL_KEY = "pitchIntakePrefill";
const DRAFT_KEY = "pitchIntakeDraft";

const sessionBoost: Record<string, number> = {};
const lastServer: Record<string, number> = {};

export function encodePitchTags(input: {
  category: string;
  deadline: string;
  rewards: string[];
  revenueSharePct: number | null;
  tokenizeLater: boolean;
  fileNames: string[];
}): string[] {
  const tags = [input.category];
  if (input.deadline.trim()) tags.push(`deadline:${input.deadline.trim()}`);
  for (const key of input.rewards) {
    if (PITCH_REWARDS.some((reward) => reward.key === key)) tags.push(`reward:${key}`);
  }
  if (input.tokenizeLater) tags.push("tokenize_later");
  for (const name of input.fileNames) {
    const clean = name.replace(/:/g, " ").trim().slice(0, 60);
    if (clean) tags.push(`file:${clean}`);
  }
  return tags;
}

export function readPitchOffer(
  categories: (string | null | undefined)[] | null | undefined,
  note: string | null | undefined,
  opts: { tokenizeLater?: boolean } = {},
): PitchOffer {
  const tags = (categories ?? []).filter((tag): tag is string => !!tag && tag.trim().length > 0);
  const category = tags.find((tag) => PITCH_CATEGORIES.some((item) => item.key === tag)) ?? null;
  let deadline: string | null = null;
  const rewards: PitchReward[] = [];
  const files: string[] = [];
  let tokenizeLater = !!opts.tokenizeLater;

  for (const tag of tags) {
    if (tag.startsWith("deadline:")) {
      deadline = tag.slice("deadline:".length).trim() || null;
    } else if (tag === "tokenize_later") {
      tokenizeLater = true;
    } else if (tag.startsWith("file:")) {
      const name = tag.slice("file:".length).trim();
      if (name) files.push(name);
    } else if (tag.startsWith("reward:")) {
      const [key, pctRaw] = tag.slice("reward:".length).split(":");
      const known = PITCH_REWARDS.find((reward) => reward.key === key);
      if (!known) continue;
      rewards.push({ key: known.key, label: known.label });
    }
  }

  return {
    category,
    categoryLabel: PITCH_CATEGORIES.find((item) => item.key === category)?.label ?? null,
    deadline,
    rewards,
    note: (note ?? "").trim(),
    tokenizeLater,
    files,
  };
}

export function rewardLabel(reward: PitchReward): string {
  return reward.label;
}

export function formatDeadline(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });
}

export function progressPercent(raised: number, goal: number): number {
  if (!Number.isFinite(goal) || goal <= 0) return 0;
  if (!Number.isFinite(raised) || raised <= 0) return 0;
  return Math.max(0, Math.min(100, (raised / goal) * 100));
}

/** Plain-language pledge agreement built from what the creator offered. */
export function agreementText(title: string, amountCad: number, offer: PitchOffer): string {
  const name = title.trim() || "this pitch";
  const lines = [
    `You are pledging ${formatCad(amountCad)} toward "${name}".`,
    "The amount is in Canadian dollars.",
  ];
  if (offer.rewards.length === 0 && !offer.note) {
    lines.push("The creator has not listed a specific return yet. You are still backing the goal.");
  } else {
    lines.push("What backers get:");
    for (const reward of offer.rewards) lines.push(rewardLabel(reward));
    if (offer.note) lines.push(offer.note);
  }
  lines.push("Your card is charged when you back.");
  lines.push("If the goal isn't met, you're fully refunded. This is not equity and it is not a security.");
  return lines.join("\n");
}

export function stashPitchPrefill(prefill: { title?: string; summary?: string }) {
  try {
    sessionStorage.setItem(PREFILL_KEY, JSON.stringify(prefill));
  } catch {
    /* Private browsing can block storage. The form still opens empty. */
  }
}

export function takePitchPrefill(): { title: string; summary: string } | null {
  try {
    const direct = sessionStorage.getItem(PREFILL_KEY);
    const legacy = sessionStorage.getItem("newProjectPrefill");
    sessionStorage.removeItem(PREFILL_KEY);
    sessionStorage.removeItem("newProjectPrefill");
    const raw = direct || legacy;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: unknown; summary?: unknown; scope?: unknown };
    const title = typeof parsed.title === "string" ? parsed.title : "";
    const summarySource = typeof parsed.summary === "string"
      ? parsed.summary
      : typeof parsed.scope === "string"
        ? parsed.scope
        : "";
    const summary = summarySource.split("\n")[0].slice(0, 140);
    if (!title && !summary) return null;
    return { title, summary };
  } catch {
    return null;
  }
}

export function savePitchDraft(draft: PitchDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* The sign-in hop can live without the draft. */
  }
}

function textField(value: unknown): string {
  if (typeof value !== "string") return "";
  return value;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string");
}

function draftFrom(parsed: Partial<PitchDraft>): PitchDraft {
  return {
    title: textField(parsed.title),
    summary: textField(parsed.summary),
    category: textField(parsed.category),
    goal: textField(parsed.goal),
    deadline: textField(parsed.deadline),
    rewards: stringList(parsed.rewards),
    revenueSharePct: textField(parsed.revenueSharePct),
    note: textField(parsed.note),
    tokenizeLater: !!parsed.tokenizeLater,
    rewardTiers: Array.isArray(parsed.rewardTiers) ? parsed.rewardTiers : [],
    sponsorPackages: Array.isArray(parsed.sponsorPackages) ? parsed.sponsorPackages : [],
    investorOpen: !!parsed.investorOpen,
  };
}

export function takePitchDraft(): PitchDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PitchDraft>;
    if (!parsed) return null;
    if (typeof parsed !== "object") return null;
    return draftFrom(parsed);
  } catch {
    return null;
  }
}

/** A pledge that reached the database, so the bar can move before a refetch. */
export function noteSavedPledge(projectId: string, amountCad: number) {
  sessionBoost[projectId] = (sessionBoost[projectId] ?? 0) + amountCad;
}

/**
 * Server total plus a pledge saved in this visit, until the refetch catches up.
 * A failed write is not stored in the browser.
 */
export function shownRaised(projectId: string, server: number): number {
  const safeServer = Number.isFinite(server) ? server : 0;
  const boost = sessionBoost[projectId] ?? 0;
  const prev = lastServer[projectId];
  if (boost > 0 && prev != null && safeServer >= prev + boost - 0.01) {
    sessionBoost[projectId] = 0;
  }
  lastServer[projectId] = safeServer;
  return safeServer + (sessionBoost[projectId] ?? 0);
}

export function resetPledgeMemory() {
  for (const key of Object.keys(sessionBoost)) delete sessionBoost[key];
  for (const key of Object.keys(lastServer)) delete lastServer[key];
}
