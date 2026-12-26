/**
 * Turns a rhozeland.com handoff snapshot into a RhozeOS draft the same person can publish.
 * The snapshot is trusted only after handoff-export accepts the one-time token.
 */
import { getPitch, savePitchDraft, type PitchWrite } from "@/lib/pitch-db";

export const RHOZELAND_EXPORT = "https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/handoff-export";
const STASH = "rhozeos-handoff-snapshot";

export type RhozelandSnapshot = {
  source_ref?: string;
  project?: { title?: string; summary?: string; creator_name?: string; cover_url?: string | null };
  pitch?: { goal_cad?: number | null; deadline_at?: string | null; backers_get?: string };
  roadmap?: { title?: string; deliverable?: string; due_on?: string | null }[];
  account?: { email?: string; user_id?: string; name?: string };
};

export function stashSnapshot(snapshot: RhozelandSnapshot) {
  sessionStorage.setItem(STASH, JSON.stringify(snapshot));
}

export function readStashedSnapshot(): RhozelandSnapshot | null {
  try {
    const raw = sessionStorage.getItem(STASH);
    return raw ? JSON.parse(raw) as RhozelandSnapshot : null;
  } catch {
    return null;
  }
}

export function sameAccount(snapshot: RhozelandSnapshot, email: string | null | undefined) {
  const expected = String(snapshot.account?.email || "").trim().toLowerCase();
  const actual = String(email || "").trim().toLowerCase();
  return !!expected && expected === actual;
}

function deadlineOf(snapshot: RhozelandSnapshot) {
  const raw = String(snapshot.pitch?.deadline_at || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const next = new Date();
  next.setDate(next.getDate() + 90);
  return next.toISOString().slice(0, 10);
}

function httpsCover(url: string | null | undefined) {
  return url && /^https:\/\//i.test(url) ? url : null;
}

function goalOf(snapshot: RhozelandSnapshot) {
  const goal = Number(snapshot.pitch?.goal_cad);
  return Number.isFinite(goal) && goal > 0 ? goal : 1;
}

function milestonesOf(snapshot: RhozelandSnapshot): PitchWrite["milestones"] {
  return (snapshot.roadmap || []).map((row) => ({
    phase: "Production",
    title: String(row.title || "Milestone").slice(0, 120),
    targetDate: String(row.due_on || "").slice(0, 10),
    amountCad: "",
    percent: "",
  }));
}

export function draftFromSnapshot(snapshot: RhozelandSnapshot): PitchWrite {
  return {
    title: String(snapshot.project?.title || "Untitled project").slice(0, 120),
    summary: String(snapshot.project?.summary || snapshot.pitch?.backers_get || "").slice(0, 4000),
    cover: httpsCover(snapshot.project?.cover_url),
    goalCad: goalOf(snapshot),
    deadline: deadlineOf(snapshot),
    rewards: [],
    tokenizeInterest: false,
    milestones: milestonesOf(snapshot),
  };
}

function exportMessage(code: string) {
  if (code === "token_reused") return "This handoff was already opened. Start again from rhozeland.com.";
  return "This handoff expired. Open the project again from rhozeland.com.";
}

export async function exportHandoff(token: string): Promise<RhozelandSnapshot> {
  const res = await fetch(`${RHOZELAND_EXPORT}?token=${encodeURIComponent(token)}`);
  const body = await res.json().catch(() => ({}));
  if (res.ok && body?.snapshot) return body.snapshot as RhozelandSnapshot;
  throw new Error(exportMessage(String(body?.error || "")));
}

export async function prepareHandoff(token: string) {
  if (!token) return readStashedSnapshot();
  const snapshot = await exportHandoff(token);
  stashSnapshot(snapshot);
  history.replaceState(null, "", "/handoff");
  return snapshot;
}

export async function finishHandoff(token: string, email: string | null | undefined, userId: string) {
  const snapshot = await prepareHandoff(token);
  if (!snapshot) throw new Error("Open this project from rhozeland.com so your account can come with it.");
  if (!sameAccount(snapshot, email)) {
    const expected = snapshot.account?.email || "the same email";
    throw new Error(`Sign in to RhozeOS with ${expected} to publish this project on your account.`);
  }
  return openPublishDraft(userId, snapshot);
}

export async function openPublishDraft(userId: string, snapshot: RhozelandSnapshot) {
  const releaseId = String(snapshot.source_ref || "");
  const key = releaseId ? `rhozeos-handoff:${releaseId}` : "";
  const saved = key ? localStorage.getItem(key) : null;
  if (saved) {
    const existing = await getPitch(saved);
    if (existing && existing.creator_id === userId) return existing.id;
  }
  const id = await savePitchDraft(userId, draftFromSnapshot(snapshot));
  if (key) localStorage.setItem(key, id);
  return id;
}
