/**
 * Stores a verified Distribute snapshot on RhozeOS.
 * The browser never talks to rhozeland.com directly — this runs with the service role.
 */
import { jsonResponse } from "./cors.ts";
import { serviceClient, type ServiceClient } from "./edge-auth.ts";
import {
  maskEmail,
  normalizeSnapshot,
  verifyHandoff,
  type HandoffClaims,
  type NormalizedHandoff,
} from "./handoff-contract.ts";

const DEFAULT_COM_BASE = "https://www.rhozeland.com";

type AuthUser = {
  id: string;
  email: string;
  emailConfirmed: boolean;
};

export async function readSignedInUser(req: Request): Promise<{ user: AuthUser } | { response: Response }> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { response: jsonResponse({ error: "sign_in_required" }, 401) };
  }
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const supabaseUser = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data, error } = await supabaseUser.auth.getUser();
  const user = data.user;
  if (error || !user?.email) return { response: jsonResponse({ error: "sign_in_required" }, 401) };
  return {
    user: {
      id: user.id,
      email: user.email.trim().toLowerCase(),
      emailConfirmed: !!user.email_confirmed_at,
    },
  };
}

function goalStatus(status: string) {
  const value = status.toLowerCase();
  if (["approved", "completed", "done", "shipped"].includes(value)) return "completed";
  if (value === "active" || value === "in_progress") return "in_progress";
  return "pending";
}

type LinkRow = { id: string; user_id: string; rhozeland_user_id: string };

function linkConflict(input: { mine: LinkRow | null; theirs: LinkRow | null; userId: string; rhozelandUserId: string }) {
  const { mine, theirs, userId, rhozelandUserId } = input;
  if (mine && mine.rhozeland_user_id !== rhozelandUserId) return "already_linked";
  if (theirs && theirs.user_id !== userId) return "account_taken";
  return null;
}

function linkRecord(userId: string, snapshot: NormalizedHandoff) {
  const profile = snapshot.profile;
  return {
    user_id: userId,
    rhozeland_user_id: profile.user_id,
    email: profile.email,
    display_name: profile.display_name,
    avatar_url: profile.avatar_url,
    bio: profile.bio,
    headline: profile.headline,
    location: profile.location,
    username: profile.username,
    website: profile.website,
    points_balance: snapshot.rewards.balance,
    profile,
    last_synced_at: new Date().toISOString(),
  };
}

async function writeLink(admin: ServiceClient, mine: LinkRow | null, record: ReturnType<typeof linkRecord>) {
  if (mine) {
    return admin.from("rhozeland_account_links").update(record).eq("id", mine.id).select("id").single();
  }
  return admin.from("rhozeland_account_links").insert(record).select("id").single();
}

async function replaceLedger(input: { admin: ServiceClient; userId: string; linkId: string; snapshot: NormalizedHandoff }) {
  const { admin, userId, linkId, snapshot } = input;
  await admin.from("rhozeland_points_ledger").delete().eq("link_id", linkId);
  if (!snapshot.rewards.ledger.length) return;
  const { error } = await admin.from("rhozeland_points_ledger").insert(
    snapshot.rewards.ledger.map((entry) => ({
      user_id: userId,
      link_id: linkId,
      source_ref: entry.id,
      amount: entry.amount,
      balance_after: entry.balance_after,
      reason: entry.reason,
      occurred_at: entry.occurred_at,
    })),
  );
  if (error) throw error;
}

function assignBlank(input: { patch: Record<string, string>; key: string; current: string | null; incoming: string | null }) {
  if (input.current) return;
  if (!input.incoming) return;
  input.patch[input.key] = input.incoming;
}

function blankPatch(current: Record<string, string | null>, incoming: NormalizedHandoff["profile"]) {
  const patch: Record<string, string> = {};
  assignBlank({ patch, key: "display_name", current: current.display_name, incoming: incoming.display_name });
  assignBlank({ patch, key: "avatar_url", current: current.avatar_url, incoming: incoming.avatar_url });
  assignBlank({ patch, key: "bio", current: current.bio, incoming: incoming.bio });
  assignBlank({ patch, key: "headline", current: current.headline, incoming: incoming.headline });
  assignBlank({ patch, key: "location", current: current.location, incoming: incoming.location });
  assignBlank({ patch, key: "username", current: current.username, incoming: incoming.username });
  return patch;
}

async function fillBlankProfile(admin: ServiceClient, userId: string, profile: NormalizedHandoff["profile"]) {
  const { data } = await admin
    .from("profiles")
    .select("display_name, avatar_url, bio, headline, location, username")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return;
  const patch = blankPatch(data, profile);
  if (!Object.keys(patch).length) return;
  await admin.from("profiles").update(patch).eq("user_id", userId);
}

async function upsertLink(admin: ServiceClient, userId: string, snapshot: NormalizedHandoff) {
  const profile = snapshot.profile;
  const [{ data: mine, error: mineError }, { data: theirs, error: theirsError }] = await Promise.all([
    admin.from("rhozeland_account_links").select("id, user_id, rhozeland_user_id").eq("user_id", userId).maybeSingle(),
    admin.from("rhozeland_account_links").select("id, user_id, rhozeland_user_id").eq("rhozeland_user_id", profile.user_id).maybeSingle(),
  ]);
  if (mineError) throw mineError;
  if (theirsError) throw theirsError;
  const problem = linkConflict({ mine, theirs, userId, rhozelandUserId: profile.user_id });
  if (problem) return { error: jsonResponse({ error: problem }, 409) };
  const { data: link, error } = await writeLink(admin, mine, linkRecord(userId, snapshot));
  if (error) throw error;
  await replaceLedger({ admin, userId, linkId: link.id, snapshot });
  await fillBlankProfile(admin, userId, profile);
  return { linkId: link.id as string };
}

type DraftJob = {
  admin: ServiceClient;
  userId: string;
  handoffId: string;
  snapshot: NormalizedHandoff;
  existingProjectId: string | null;
};

function isoOrNull(value: string | null) {
  if (!value) return null;
  if (Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

async function insertDraft(job: DraftJob) {
  const snapshot = job.snapshot;
  const { data, error } = await job.admin
    .from("projects")
    .insert({
      user_id: job.userId,
      title: snapshot.project.title,
      description: snapshot.project.summary || null,
      cover_image_url: snapshot.project.cover_url,
      pitch_media_url: snapshot.project.cover_url,
      categories: snapshot.project.categories,
      client_name: snapshot.project.creator_name || null,
      rhozeland_creator_name: snapshot.project.creator_name || null,
      rhozeland_handoff_id: job.handoffId,
      pitch_ask_cad: snapshot.pitch.goal_cad,
      pitch_deadline_at: isoOrNull(snapshot.pitch.deadline_at),
      pitch_backers_get: snapshot.pitch.backers_get || null,
      status: "draft",
      is_public: false,
      project_type: "release",
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function ensureDraft(job: DraftJob) {
  if (job.existingProjectId) return job.existingProjectId;
  return insertDraft(job);
}

async function rowCount(admin: ServiceClient, table: string, projectId: string) {
  const { count } = await admin.from(table).select("id", { count: "exact", head: true }).eq("project_id", projectId);
  return count ?? 0;
}

async function ensureGoals(job: DraftJob, projectId: string) {
  if (!job.snapshot.roadmap.length) return;
  if (await rowCount(job.admin, "project_goals", projectId)) return;
  const { error } = await job.admin.from("project_goals").insert(
    job.snapshot.roadmap.map((item, index) => ({
      project_id: projectId,
      user_id: job.userId,
      title: item.title,
      description: item.deliverable || null,
      due_date: isoOrNull(item.due_on),
      status: goalStatus(item.status),
      sort_order: index,
    })),
  );
  if (error) throw error;
}

async function ensureFiles(job: DraftJob, projectId: string) {
  if (!job.snapshot.files.length) return;
  if (await rowCount(job.admin, "project_handoff_files", projectId)) return;
  const { error } = await job.admin.from("project_handoff_files").insert(
    job.snapshot.files.map((file) => ({
      project_id: projectId,
      user_id: job.userId,
      source_id: file.id || null,
      name: file.name,
      url: file.url,
      kind: file.kind || null,
    })),
  );
  if (error) throw error;
}

async function materializeProject(job: DraftJob) {
  const projectId = await ensureDraft(job);
  await ensureGoals(job, projectId);
  await ensureFiles(job, projectId);
  return projectId;
}

function exportUrl(token: string) {
  const base = (Deno.env.get("RHOZELAND_COM_BASE") || DEFAULT_COM_BASE).replace(/\/+$/, "");
  return `${base}/functions/v1/handoff-export?token=${encodeURIComponent(token)}`;
}

function failureStatus(status: number) {
  if (status === 409) return 409;
  if (status === 400) return 400;
  return 401;
}

function exportErrorCode(body: { error?: unknown }) {
  if (typeof body.error === "string") return body.error;
  return "token_expired";
}

function exportPayload(body: { snapshot?: unknown; handoff_id?: unknown; error?: unknown }, ok: boolean, status: number) {
  if (!ok) return { response: jsonResponse({ error: exportErrorCode(body) }, failureStatus(status)) };
  if (!body.snapshot) return { response: jsonResponse({ error: "validation" }, 400) };
  if (!body.handoff_id) return { response: jsonResponse({ error: "validation" }, 400) };
  return { snapshot: body.snapshot, handoffId: String(body.handoff_id) };
}

async function callExport(token: string) {
  try {
    const response = await fetch(exportUrl(token), { method: "GET", signal: AbortSignal.timeout(15000) });
    const body = await response.json().catch(() => ({}));
    return exportPayload(body, response.ok, response.status);
  } catch (err) {
    console.error("handoff-export unreachable", err instanceof Error ? err.message : "error");
    return { response: jsonResponse({ error: "export_unavailable" }, 502) };
  }
}

function jobFor(input: { admin: ServiceClient; userId: string; handoffId: string; row: ImportRow }): DraftJob {
  const { admin, userId, handoffId, row } = input;
  return {
    admin,
    userId,
    handoffId,
    snapshot: row.snapshot as NormalizedHandoff,
    existingProjectId: row.project_id,
  };
}

async function finishSaved(input: { admin: ServiceClient; user: AuthUser; handoffId: string; row: ImportRow }) {
  const { admin, user, handoffId, row } = input;
  const projectId = await materializeProject(jobFor({ admin, userId: user.id, handoffId, row }));
  const patch: { project_id: string; updated_at: string; status?: string } = {
    project_id: projectId,
    updated_at: new Date().toISOString(),
  };
  if (!row.project_id) patch.status = "ready";
  await admin.from("rhozeland_handoff_imports").update(patch).eq("id", row.id);
  const linked = await upsertLink(admin, user.id, row.snapshot as NormalizedHandoff);
  if ("error" in linked) return linked.error;
  return jsonResponse({ import_id: row.id, project_id: projectId });
}

function stillClaiming(existing: ImportRow | null) {
  if (!existing) return false;
  if (existing.snapshot) return false;
  return claimIsFresh(existing);
}

function claimIsFresh(row: ImportRow) {
  const age = Date.now() - Date.parse(row.updated_at);
  if (!Number.isFinite(age)) return false;
  return age < 20_000;
}

async function markFailed(admin: ServiceClient, id: string) {
  await admin.from("rhozeland_handoff_imports").update({
    status: "failed",
    updated_at: new Date().toISOString(),
  }).eq("id", id);
}

async function storeExport(input: {
  admin: ServiceClient;
  user: AuthUser;
  claims: HandoffClaims;
  claimId: string;
  exported: { snapshot: unknown; handoffId: string };
}) {
  const { admin, user, claims, claimId, exported } = input;
  if (exported.handoffId !== claims.handoff_id) return jsonResponse({ error: "validation" }, 400);
  const normalized = normalizeSnapshot(exported.snapshot, claims);
  if (!normalized.ok) {
    await markFailed(admin, claimId);
    return jsonResponse({ error: "validation" }, 400);
  }
  const { error: saveError } = await admin.from("rhozeland_handoff_imports").update({
    snapshot: normalized.snapshot,
    source_ref: normalized.snapshot.source_ref,
    status: "ready",
    updated_at: new Date().toISOString(),
  }).eq("id", claimId);
  if (saveError) throw saveError;
  const linked = await upsertLink(admin, user.id, normalized.snapshot);
  if ("error" in linked) return linked.error;
  const projectId = await materializeProject({
    admin,
    userId: user.id,
    handoffId: claims.handoff_id,
    snapshot: normalized.snapshot,
    existingProjectId: null,
  });
  await admin.from("rhozeland_handoff_imports").update({
    project_id: projectId,
    updated_at: new Date().toISOString(),
  }).eq("id", claimId);
  return jsonResponse({ import_id: claimId, project_id: projectId });
}

async function openToken(req: Request, user: AuthUser) {
  if (!user.emailConfirmed) return { response: jsonResponse({ error: "email_unverified" }, 403) };
  const payload = await req.json().catch(() => ({}));
  const token = String(payload?.token ?? "").trim();
  const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
  if (!secret) return { response: jsonResponse({ error: "handoff_not_configured" }, 500) };
  const claims = await verifyHandoff({ secret, token });
  if (!claims) return { response: jsonResponse({ error: "token_expired" }, 401) };
  if (claims.email.trim().toLowerCase() !== user.email) {
    return { response: jsonResponse({ error: "email_mismatch", masked_email: maskEmail(claims.email) }, 403) };
  }
  return { token, claims };
}

/**
 * Verify the token, pull the snapshot once, and attach it to the signed-in person.
 * A second call with the same token returns the import we already saved.
 */
function ownedElsewhere(existing: ImportRow | null, userId: string) {
  if (!existing) return false;
  return existing.user_id !== userId;
}

async function alreadyImported(input: { admin: ServiceClient; user: AuthUser; handoffId: string; existing: ImportRow | null }) {
  const { admin, user, handoffId, existing } = input;
  if (!existing?.snapshot) return null;
  return finishSaved({ admin, user, handoffId, row: existing });
}

async function resumeReadyClaim(input: { admin: ServiceClient; user: AuthUser; claims: HandoffClaims; claim: { id: string; ready?: boolean } }) {
  const { admin, user, claims, claim } = input;
  if (!claim.ready) return null;
  const saved = await loadImport(admin, claims.handoff_id);
  if (!saved?.snapshot) return null;
  return finishSaved({ admin, user, handoffId: claims.handoff_id, row: saved });
}

/**
 * Verify the token, pull the snapshot once, and attach it to the signed-in person.
 * A second call with the same token returns the import we already saved.
 */
export async function receiveHandoff(req: Request, user: AuthUser) {
  const opened = await openToken(req, user);
  if ("response" in opened) return opened.response;
  const admin = serviceClient();
  const existing = await loadImport(admin, opened.claims.handoff_id);
  if (ownedElsewhere(existing, user.id)) return jsonResponse({ error: "account_taken" }, 409);
  const saved = await alreadyImported({ admin, user, handoffId: opened.claims.handoff_id, existing });
  if (saved) return saved;
  if (stillClaiming(existing)) return jsonResponse({ error: "import_in_progress" }, 409);
  const claim = existing ?? await insertClaim(admin, user, opened.claims);
  if ("response" in claim) return claim.response;
  const resumed = await resumeReadyClaim({ admin, user, claims: opened.claims, claim });
  if (resumed) return resumed;
  const exported = await callExport(opened.token);
  if ("response" in exported) {
    await markFailed(admin, claim.id);
    return exported.response;
  }
  return storeExport({ admin, user, claims: opened.claims, claimId: claim.id, exported });
}

type ImportRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  snapshot: NormalizedHandoff | null;
  updated_at: string;
};

function keptSnapshot(snapshot: unknown, status: string) {
  if (!snapshot) return null;
  if (status === "failed") return null;
  return snapshot as NormalizedHandoff;
}

async function loadImport(admin: ServiceClient, handoffId: string): Promise<ImportRow | null> {
  const { data, error } = await admin
    .from("rhozeland_handoff_imports")
    .select("id, user_id, project_id, snapshot, status, updated_at")
    .eq("handoff_id", handoffId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    user_id: data.user_id,
    project_id: data.project_id,
    updated_at: data.updated_at,
    snapshot: keptSnapshot(data.snapshot, data.status),
  };
}

function savedClaimId(data: { id?: string } | null, error: unknown) {
  if (error) return null;
  if (!data?.id) return null;
  return data.id;
}

function isDuplicate(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "23505";
}

function sameOwnerReady(row: ImportRow | null, userId: string) {
  if (!row) return false;
  if (row.user_id !== userId) return false;
  return Boolean(row.snapshot);
}

function otherOwner(row: ImportRow | null, userId: string) {
  if (!row) return false;
  return row.user_id !== userId;
}

function readyClaimId(row: ImportRow | null, userId: string) {
  if (!sameOwnerReady(row, userId)) return null;
  return row ? row.id : null;
}

async function claimAfterRace(admin: ServiceClient, user: AuthUser, handoffId: string) {
  const raced = await loadImport(admin, handoffId);
  const ready = readyClaimId(raced, user.id);
  if (ready) return { id: ready, ready: true as const };
  if (otherOwner(raced, user.id)) return { response: jsonResponse({ error: "account_taken" }, 409) };
  return { response: jsonResponse({ error: "import_in_progress" }, 409) };
}

async function insertClaim(admin: ServiceClient, user: AuthUser, claims: HandoffClaims) {
  const { data, error } = await admin.from("rhozeland_handoff_imports").insert({
    user_id: user.id,
    handoff_id: claims.handoff_id,
    jti: claims.jti,
    snapshot_hash: claims.snapshot_hash,
    email: user.email,
    status: "claiming",
  }).select("id").single();
  const id = savedClaimId(data, error);
  if (id) return { id };
  if (!error) return claimAfterRace(admin, user, claims.handoff_id);
  if (isDuplicate(error)) return claimAfterRace(admin, user, claims.handoff_id);
  throw error;
}
