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

async function upsertLink(admin: ServiceClient, userId: string, snapshot: NormalizedHandoff) {
  const profile = snapshot.profile;
  const [{ data: mine, error: mineError }, { data: theirs, error: theirsError }] = await Promise.all([
    admin.from("rhozeland_account_links").select("id, user_id, rhozeland_user_id").eq("user_id", userId).maybeSingle(),
    admin.from("rhozeland_account_links").select("id, user_id, rhozeland_user_id").eq("rhozeland_user_id", profile.user_id).maybeSingle(),
  ]);
  if (mineError) throw mineError;
  if (theirsError) throw theirsError;
  if (mine && mine.rhozeland_user_id !== profile.user_id) {
    return { error: jsonResponse({ error: "already_linked" }, 409) };
  }
  if (theirs && theirs.user_id !== userId) {
    return { error: jsonResponse({ error: "account_taken" }, 409) };
  }

  const record = {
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

  const { data: link, error } = mine
    ? await admin.from("rhozeland_account_links").update(record).eq("id", mine.id).select("id").single()
    : await admin.from("rhozeland_account_links").insert(record).select("id").single();
  if (error) throw error;

  // Replace the copied ledger so a later Distribute shows the latest balance story.
  await admin.from("rhozeland_points_ledger").delete().eq("link_id", link.id);
  if (snapshot.rewards.ledger.length) {
    const { error: ledgerError } = await admin.from("rhozeland_points_ledger").insert(
      snapshot.rewards.ledger.map((entry) => ({
        user_id: userId,
        link_id: link.id,
        source_ref: entry.id,
        amount: entry.amount,
        balance_after: entry.balance_after,
        reason: entry.reason,
        occurred_at: entry.occurred_at,
      })),
    );
    if (ledgerError) throw ledgerError;
  }

  // Fill blank RhozeOS profile fields only. Never overwrite a name the person already set.
  const { data: appProfile } = await admin
    .from("profiles")
    .select("display_name, avatar_url, bio, headline, location, username")
    .eq("user_id", userId)
    .maybeSingle();
  if (appProfile) {
    const patch: Record<string, string> = {};
    if (!appProfile.display_name && profile.display_name) patch.display_name = profile.display_name;
    if (!appProfile.avatar_url && profile.avatar_url) patch.avatar_url = profile.avatar_url;
    if (!appProfile.bio && profile.bio) patch.bio = profile.bio;
    if (!appProfile.headline && profile.headline) patch.headline = profile.headline;
    if (!appProfile.location && profile.location) patch.location = profile.location;
    if (!appProfile.username && profile.username) patch.username = profile.username;
    if (Object.keys(patch).length) {
      await admin.from("profiles").update(patch).eq("user_id", userId);
    }
  }

  return { linkId: link.id as string };
}

async function materializeProject(
  admin: ServiceClient,
  userId: string,
  handoffId: string,
  snapshot: NormalizedHandoff,
  existingProjectId: string | null,
) {
  let projectId = existingProjectId;
  if (!projectId) {
    const deadline = snapshot.pitch.deadline_at && !Number.isNaN(Date.parse(snapshot.pitch.deadline_at))
      ? new Date(snapshot.pitch.deadline_at).toISOString()
      : null;
    const { data: project, error } = await admin
      .from("projects")
      .insert({
        user_id: userId,
        title: snapshot.project.title,
        description: snapshot.project.summary || null,
        cover_image_url: snapshot.project.cover_url,
        pitch_media_url: snapshot.project.cover_url,
        categories: snapshot.project.categories,
        client_name: snapshot.project.creator_name || null,
        rhozeland_creator_name: snapshot.project.creator_name || null,
        rhozeland_handoff_id: handoffId,
        pitch_ask_cad: snapshot.pitch.goal_cad,
        pitch_deadline_at: deadline,
        pitch_backers_get: snapshot.pitch.backers_get || null,
        status: "draft",
        is_public: false,
        project_type: "release",
      })
      .select("id")
      .single();
    if (error) throw error;
    projectId = project.id as string;
  }

  const { count: goalCount } = await admin
    .from("project_goals")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  if (snapshot.roadmap.length && !goalCount) {
    const { error: goalError } = await admin.from("project_goals").insert(
      snapshot.roadmap.map((item, index) => ({
        project_id: projectId,
        user_id: userId,
        title: item.title,
        description: item.deliverable || null,
        due_date: item.due_on && !Number.isNaN(Date.parse(item.due_on)) ? new Date(item.due_on).toISOString() : null,
        status: goalStatus(item.status),
        sort_order: index,
      })),
    );
    if (goalError) throw goalError;
  }

  const { count: fileCount } = await admin
    .from("project_handoff_files")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  if (snapshot.files.length && !fileCount) {
    const { error: fileError } = await admin.from("project_handoff_files").insert(
      snapshot.files.map((file) => ({
        project_id: projectId,
        user_id: userId,
        source_id: file.id || null,
        name: file.name,
        url: file.url,
        kind: file.kind || null,
      })),
    );
    if (fileError) throw fileError;
  }

  return projectId;
}

async function callExport(token: string) {
  const base = (Deno.env.get("RHOZELAND_COM_BASE") || DEFAULT_COM_BASE).replace(/\/+$/, "");
  const url = `${base}/functions/v1/handoff-export?token=${encodeURIComponent(token)}`;
  let response: Response;
  try {
    response = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15000) });
  } catch (err) {
    console.error("handoff-export unreachable", err instanceof Error ? err.message : "error");
    return { response: jsonResponse({ error: "export_unavailable" }, 502) };
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : "token_expired";
    const status = response.status === 409 ? 409 : response.status === 400 ? 400 : 401;
    return { response: jsonResponse({ error: code }, status) };
  }
  if (!body?.snapshot || !body?.handoff_id) {
    return { response: jsonResponse({ error: "validation" }, 400) };
  }
  return { snapshot: body.snapshot, handoffId: String(body.handoff_id) };
}

/**
 * Verify the token, pull the snapshot once, and attach it to the signed-in person.
 * A second call with the same token returns the import we already saved.
 */
export async function receiveHandoff(req: Request, user: AuthUser) {
  if (!user.emailConfirmed) {
    return jsonResponse({ error: "email_unverified" }, 403);
  }
  const payload = await req.json().catch(() => ({}));
  const token = String(payload?.token ?? "").trim();
  const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
  if (!secret) return jsonResponse({ error: "handoff_not_configured" }, 500);

  const claims = await verifyHandoff(secret, token);
  if (!claims) return jsonResponse({ error: "token_expired" }, 401);
  if (claims.email.trim().toLowerCase() !== user.email) {
    return jsonResponse({ error: "email_mismatch", masked_email: maskEmail(claims.email) }, 403);
  }

  const admin = serviceClient();
  const existing = await loadImport(admin, claims.handoff_id);
  if (existing?.user_id && existing.user_id !== user.id) {
    return jsonResponse({ error: "account_taken" }, 409);
  }
  if (existing?.snapshot && existing.user_id === user.id) {
    const projectId = await materializeProject(
      admin, user.id, claims.handoff_id, existing.snapshot, existing.project_id,
    );
    const patch: Record<string, unknown> = {
      project_id: projectId,
      updated_at: new Date().toISOString(),
    };
    if (!existing.project_id) patch.status = "ready";
    await admin.from("rhozeland_handoff_imports").update(patch).eq("id", existing.id);
    const linked = await upsertLink(admin, user.id, existing.snapshot);
    if ("error" in linked) return linked.error;
    return jsonResponse({ import_id: existing.id, project_id: projectId });
  }

  // A fresh claim means another tab is still talking to rhozeland.com. Don't export twice.
  if (existing && !existing.snapshot) {
    const age = Date.now() - Date.parse(existing.updated_at);
    if (Number.isFinite(age) && age < 20_000) {
      return jsonResponse({ error: "import_in_progress" }, 409);
    }
  }

  const claim = existing ?? await insertClaim(admin, user, claims);
  if ("response" in claim) return claim.response;
  if ("ready" in claim && claim.ready) {
    const saved = await loadImport(admin, claims.handoff_id);
    if (saved?.snapshot && saved.user_id === user.id) {
      const projectId = await materializeProject(
        admin, user.id, claims.handoff_id, saved.snapshot, saved.project_id,
      );
      const linked = await upsertLink(admin, user.id, saved.snapshot);
      if ("error" in linked) return linked.error;
      return jsonResponse({ import_id: saved.id, project_id: projectId });
    }
  }

  const exported = await callExport(token);
  if ("response" in exported) {
    await admin.from("rhozeland_handoff_imports").update({
      status: "failed",
      updated_at: new Date().toISOString(),
    }).eq("id", claim.id);
    return exported.response;
  }
  if (exported.handoffId !== claims.handoff_id) {
    return jsonResponse({ error: "validation" }, 400);
  }

  const normalized = normalizeSnapshot(exported.snapshot, claims);
  if (!normalized.ok) {
    await admin.from("rhozeland_handoff_imports").update({
      status: "failed",
      updated_at: new Date().toISOString(),
    }).eq("id", claim.id);
    return jsonResponse({ error: "validation" }, 400);
  }

  const now = new Date().toISOString();
  const { error: saveError } = await admin.from("rhozeland_handoff_imports").update({
    snapshot: normalized.snapshot,
    source_ref: normalized.snapshot.source_ref,
    status: "ready",
    updated_at: now,
  }).eq("id", claim.id);
  if (saveError) throw saveError;

  const linked = await upsertLink(admin, user.id, normalized.snapshot);
  if ("error" in linked) return linked.error;

  const projectId = await materializeProject(admin, user.id, claims.handoff_id, normalized.snapshot, null);
  await admin.from("rhozeland_handoff_imports").update({
    project_id: projectId,
    updated_at: new Date().toISOString(),
  }).eq("id", claim.id);

  return jsonResponse({ import_id: claim.id, project_id: projectId });
}

type ImportRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  snapshot: NormalizedHandoff | null;
  updated_at: string;
};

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
    snapshot: data.snapshot && data.status !== "failed" ? data.snapshot as NormalizedHandoff : null,
  };
}

async function insertClaim(
  admin: ServiceClient,
  user: AuthUser,
  claims: HandoffClaims,
): Promise<{ id: string; ready?: boolean } | { response: Response }> {
  const { data, error } = await admin.from("rhozeland_handoff_imports").insert({
    user_id: user.id,
    handoff_id: claims.handoff_id,
    jti: claims.jti,
    snapshot_hash: claims.snapshot_hash,
    email: user.email,
    status: "claiming",
  }).select("id").single();
  if (!error && data) return { id: data.id };
  const code = (error as { code?: string } | null)?.code;
  if (code && code !== "23505") throw error;
  // Another request claimed this token first. Read it back instead of exporting twice.
  const raced = await loadImport(admin, claims.handoff_id);
  if (raced?.snapshot && raced.user_id === user.id) return { id: raced.id, ready: true };
  if (raced && raced.user_id !== user.id) return { response: jsonResponse({ error: "account_taken" }, 409) };
  return { response: jsonResponse({ error: "import_in_progress" }, 409) };
}
