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

type HandoffToken = { token: string };
type HandoffOwner = { token: string; email?: string | null; userId: string };
type ExportBody = { snapshot?: RhozelandSnapshot; error?: string };

function exportMessage(failure: { code: string }) {
  if (failure.code === "token_reused") return "This handoff was already opened. Start again from rhozeland.com.";
  return "This handoff expired. Open the project again from rhozeland.com.";
}

async function readExport(res: Response) {
  try {
    return await res.json() as ExportBody;
  } catch {
    return {};
  }
}

function snapshotFromBody(result: { ok: boolean; body: ExportBody }) {
  if (result.ok && result.body.snapshot) return result.body.snapshot;
  const code = result.body.error ? result.body.error : "";
  throw new Error(exportMessage({ code }));
}

export async function exportHandoff(request: HandoffToken): Promise<RhozelandSnapshot> {
  const res = await fetch(`${RHOZELAND_EXPORT}?token=${encodeURIComponent(request.token)}`);
  return snapshotFromBody({ ok: res.ok, body: await readExport(res) });
}

export async function prepareHandoff(request: HandoffToken) {
  if (!request.token) return readStashedSnapshot();
  const snapshot = await exportHandoff(request);
  stashSnapshot(snapshot);
  history.replaceState(null, "", "/handoff");
  return snapshot;
}

function requireSnapshot(found: { snapshot: RhozelandSnapshot | null }) {
  if (found.snapshot) return found.snapshot;
  throw new Error("Open this project from rhozeland.com so your account can come with it.");
}

function requireSameAccount(check: { snapshot: RhozelandSnapshot; email?: string | null }) {
  if (sameAccount(check.snapshot, check.email)) return;
  const account = check.snapshot.account;
  const expected = account && account.email ? account.email : "the same email";
  throw new Error(`Sign in to RhozeOS with ${expected} to publish this project on your account.`);
}

export async function finishHandoff(request: HandoffOwner) {
  const snapshot = requireSnapshot({ snapshot: await prepareHandoff(request) });
  requireSameAccount({ snapshot, email: request.email });
  return openPublishDraft({ userId: request.userId, snapshot });
}

function draftKey(snapshot: RhozelandSnapshot) {
  if (!snapshot.source_ref) return "";
  return `rhozeos-handoff:${snapshot.source_ref}`;
}

async function existingDraft(lookup: { userId: string; key: string }) {
  if (!lookup.key) return null;
  const saved = localStorage.getItem(lookup.key);
  if (!saved) return null;
  const existing = await getPitch(saved);
  if (!existing) return null;
  if (existing.creator_id !== lookup.userId) return null;
  return existing.id;
}

function rememberDraft(memory: { key: string; id: string }) {
  if (memory.key) localStorage.setItem(memory.key, memory.id);
}

export async function openPublishDraft(request: { userId: string; snapshot: RhozelandSnapshot }) {
  const key = draftKey(request.snapshot);
  const saved = await existingDraft({ userId: request.userId, key });
  if (saved) return saved;
  const id = await savePitchDraft(request.userId, draftFromSnapshot(request.snapshot));
  rememberDraft({ key, id });
  return id;
}
