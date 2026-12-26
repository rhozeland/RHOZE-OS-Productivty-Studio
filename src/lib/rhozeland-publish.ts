/**
 * Turns a rhozeland.com handoff snapshot into a RhozeOS draft the same person can publish.
 * The snapshot is trusted only after handoff-export accepts the one-time token.
 */
import { getPitch, savePitchDraft } from "@/lib/pitch-db";
import { draftFromSnapshot } from "@/lib/rhozeland-draft";
import {
  readStashedSnapshot,
  sameAccount,
  stashSnapshot,
  type RhozelandSnapshot,
} from "@/lib/rhozeland-snapshot";

export const RHOZELAND_EXPORT = "https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/handoff-export";

export type { RhozelandSnapshot };
export { draftFromSnapshot, sameAccount };

function exportMessage(code: string) {
  if (code === "token_reused") return "This handoff was already opened. Start again from rhozeland.com.";
  return "This handoff expired. Open the project again from rhozeland.com.";
}

async function readExport(res: Response) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

function snapshotFromBody(ok: boolean, body: { snapshot?: RhozelandSnapshot; error?: string }) {
  if (ok && body.snapshot) return body.snapshot;
  throw new Error(exportMessage(String(body.error ? body.error : "")));
}

export async function exportHandoff(token: string): Promise<RhozelandSnapshot> {
  const res = await fetch(`${RHOZELAND_EXPORT}?token=${encodeURIComponent(token)}`);
  return snapshotFromBody(res.ok, await readExport(res));
}

export async function prepareHandoff(token: string) {
  if (!token) return readStashedSnapshot();
  const snapshot = await exportHandoff(token);
  stashSnapshot(snapshot);
  history.replaceState(null, "", "/handoff");
  return snapshot;
}

function requireSnapshot(snapshot: RhozelandSnapshot | null) {
  if (snapshot) return snapshot;
  throw new Error("Open this project from rhozeland.com so your account can come with it.");
}

function requireSameAccount(snapshot: RhozelandSnapshot, email: string | null | undefined) {
  if (sameAccount(snapshot, email)) return;
  const account = snapshot.account;
  const expected = account && account.email ? account.email : "the same email";
  throw new Error(`Sign in to RhozeOS with ${expected} to publish this project on your account.`);
}

export async function finishHandoff(token: string, email: string | null | undefined, userId: string) {
  const snapshot = requireSnapshot(await prepareHandoff(token));
  requireSameAccount(snapshot, email);
  return openPublishDraft(userId, snapshot);
}

function draftKey(snapshot: RhozelandSnapshot) {
  if (!snapshot.source_ref) return "";
  return `rhozeos-handoff:${snapshot.source_ref}`;
}

async function existingDraft(userId: string, key: string) {
  if (!key) return null;
  const saved = localStorage.getItem(key);
  if (!saved) return null;
  const existing = await getPitch(saved);
  if (!existing) return null;
  if (existing.creator_id !== userId) return null;
  return existing.id;
}

function rememberDraft(key: string, id: string) {
  if (key) localStorage.setItem(key, id);
}

export async function openPublishDraft(userId: string, snapshot: RhozelandSnapshot) {
  const key = draftKey(snapshot);
  const saved = await existingDraft(userId, key);
  if (saved) return saved;
  const id = await savePitchDraft(userId, draftFromSnapshot(snapshot));
  rememberDraft(key, id);
  return id;
}
