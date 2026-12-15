/**
 * Contract for the rhozeland.com handoff.
 * The signature is HMAC-SHA256 of the raw body, hex, with RHOZEOS_HANDOFF_SECRET.
 * See docs/ACCOUNTS_AND_HANDOFF.md. Keep this file matched to that doc.
 */

export const HANDOFF_MAX_AGE_MS = 15 * 60 * 1000;
export const HANDOFF_SKEW_MS = 2 * 60 * 1000;

export type HandoffTeamMember = {
  name?: string;
  email?: string;
  role?: string;
  split_percent?: number | null;
};

export type HandoffRoadmapItem = {
  phase?: string;
  title?: string;
  target_date?: string;
  amount_cad?: number | null;
  percent?: number | null;
};

export type HandoffBody = {
  schema_version: number;
  handoff_id: string;
  issued_at: string;
  expires_at: string;
  deliver_sign_in?: boolean;
  account: {
    rhozeland_user_id: string;
    email: string;
    email_verified: boolean;
    display_name?: string;
    avatar_url?: string | null;
  };
  project: {
    release_id: string;
    title: string;
    summary?: string;
    cover_url?: string | null;
    source_url?: string | null;
    goal_cad?: number | null;
    deadline?: string | null;
    story?: string;
    cultural_context?: string;
    contribution?: string;
    team?: HandoffTeamMember[];
    roadmap?: HandoffRoadmapItem[];
  };
};

export type HandoffErrorCode =
  | "invalid_signature"
  | "email_not_verified"
  | "expired"
  | "validation";

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function signRawBody(secret: string, rawBody: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  return hex(signature);
}

export function signaturesMatch(left: string, right: string): boolean {
  const a = left.trim().toLowerCase();
  const b = right.trim().toLowerCase();
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function httpsUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function checkHandoffClock(body: HandoffBody, now = Date.now()): HandoffErrorCode | null {
  const issued = new Date(body.issued_at).getTime();
  const expires = new Date(body.expires_at).getTime();
  if (!Number.isFinite(issued) || !Number.isFinite(expires)) return "expired";
  if (now + HANDOFF_SKEW_MS < issued) return "expired";
  if (now - issued > HANDOFF_MAX_AGE_MS) return "expired";
  if (expires < now - HANDOFF_SKEW_MS) return "expired";
  if (expires - issued > HANDOFF_MAX_AGE_MS) return "expired";
  return null;
}

export function validateHandoffBody(body: HandoffBody, now = Date.now()): HandoffErrorCode | null {
  if (body.schema_version !== 1) return "validation";
  if (!body.handoff_id?.trim() || !body.account?.email?.trim() || !body.account?.rhozeland_user_id?.trim()) {
    return "validation";
  }
  if (!body.project?.title?.trim() || !body.project?.release_id?.trim()) return "validation";
  if (body.account.email_verified !== true) return "email_not_verified";
  if (!httpsUrl(body.project.cover_url) || !httpsUrl(body.account.avatar_url) || !httpsUrl(body.project.source_url)) {
    return "validation";
  }
  if (body.project.goal_cad != null && !(Number(body.project.goal_cad) > 0)) return "validation";
  return checkHandoffClock(body, now);
}

export async function verifySignedBody(
  secret: string,
  rawBody: string,
  signature: string,
): Promise<boolean> {
  if (!secret || !signature) return false;
  const expected = await signRawBody(secret, rawBody);
  return signaturesMatch(expected, signature);
}

export function roadmapToMilestones(items: HandoffRoadmapItem[] | undefined) {
  return (items ?? []).map((item, index) => ({
    phase: item.phase?.trim() || "Production",
    title: item.title?.trim() || "Milestone",
    target_date: item.target_date?.trim() || null,
    amount_cad: item.amount_cad ?? null,
    percent: item.percent ?? null,
    sort_order: index,
  }));
}

export function teamToMembers(members: HandoffTeamMember[] | undefined) {
  return (members ?? [])
    .map((member) => ({
      email: member.email?.trim().toLowerCase() || null,
      display_name: (member.name || "").trim(),
      role: member.role?.trim() || "Collaborator",
      split_percent: member.split_percent ?? 0,
    }))
    .filter((member) => member.display_name.length > 0);
}
