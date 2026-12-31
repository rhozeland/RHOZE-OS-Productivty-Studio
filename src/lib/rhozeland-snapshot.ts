/**
 * Snapshot shape and the short-lived copy kept while the visitor signs in.
 */

export type RhozelandSnapshot = {
  source_ref?: string;
  project?: { title?: string; summary?: string; creator_name?: string; cover_url?: string | null; video_url?: string | null; roles?: { name?: string }[] };
  pitch?: { goal_cad?: number | null; deadline_at?: string | null; backers_get?: string };
  roadmap?: { title?: string; deliverable?: string; due_on?: string | null; status?: string; percent?: number | null }[];
  team?: { name?: string; role?: string }[];
  roles?: { name?: string }[];
  files?: { id?: string; name?: string; kind?: string; url?: string }[];
  account?: { email?: string; user_id?: string; name?: string };
};

const STASH = "rhozeos-handoff-snapshot";

export function stashSnapshot(snapshot: RhozelandSnapshot) {
  sessionStorage.setItem(STASH, JSON.stringify(snapshot));
}

function parseSnapshot(raw: string | null): RhozelandSnapshot | null {
  if (!raw) return null;
  return JSON.parse(raw) as RhozelandSnapshot;
}

export function readStashedSnapshot(): RhozelandSnapshot | null {
  try {
    return parseSnapshot(sessionStorage.getItem(STASH));
  } catch {
    return null;
  }
}

function normalizedEmail(value: string | null | undefined) {
  if (!value) return "";
  return value.trim().toLowerCase();
}

function accountEmail(snapshot: RhozelandSnapshot) {
  if (!snapshot.account) return "";
  return normalizedEmail(snapshot.account.email);
}

export function sameAccount(snapshot: RhozelandSnapshot, email: string | null | undefined) {
  const expected = accountEmail(snapshot);
  if (!expected) return false;
  return expected === normalizedEmail(email);
}
