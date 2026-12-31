/**
 * Receive a rhozeland.com signed link on the server.
 * The token is not spent until the signed-in confirmed email matches.
 * Imported work stays a draft. Backing stays closed until the owner sets a goal.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { maskEmail, readHandoffToken } from "../_shared/handoff-jwt.ts";
import { mapHandoffImport } from "../_shared/rhozeland-import-map.ts";
import { fillDraft, summaryHash, writeMappedPieces } from "../_shared/rhozeland-import-write.ts";

const EXPORT = "https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/handoff-export";
const FILES = "https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/handoff-files";

function fail(status: number, error: string, message: string, extra: Record<string, unknown> = {}) {
  return jsonResponse({ ok: false, error, message, ...extra }, status);
}

function slugFrom(title: string) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "project";
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return fail(405, "validation", "Send a POST request.");

  const auth = await requireUser(req);
  if ("response" in auth) return fail(401, "signed_out", "Sign in with the same email to open this project.");

  const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
  if (!secret) return fail(503, "not_setup", "The rhozeland.com link is not set up yet.");

  const body = await req.json().catch(() => ({})) as { token?: string };
  const token = String(body.token ?? "");
  if (!token) return fail(400, "expired", "Open this project from rhozeland.com so your account can come with it.");

  let claims;
  try {
    claims = await readHandoffToken(token, secret);
  } catch {
    return fail(400, "expired", "This handoff expired. Open the project again from rhozeland.com.");
  }

  const admin = serviceClient();
  const { data: userData } = await admin.auth.admin.getUserById(auth.userId);
  const user = userData.user;
  const email = (user?.email ?? "").trim().toLowerCase();
  const confirmed = !!user?.email_confirmed_at;
  const expected = String(claims.email ?? "").trim().toLowerCase();
  if (!confirmed || !email || email !== expected) {
    return fail(403, "wrong_account", `Sign in with ${maskEmail(expected)} to open this project.`, { masked_email: maskEmail(expected) });
  }

  const exported = await fetch(`${EXPORT}?token=${encodeURIComponent(token)}`);
  const packet = await exported.json().catch(() => ({})) as { snapshot?: Record<string, unknown>; error?: string };
  if (!exported.ok || !packet.snapshot) {
    const code = packet.error === "token_reused" ? "already_opened" : "expired";
    return fail(400, code, code === "already_opened" ? "This handoff was already opened." : "This handoff expired. Open the project again from rhozeland.com.");
  }

  const snapshot = packet.snapshot as Record<string, unknown>;
  const sourceRef = String(snapshot.source_ref ?? claims.jti ?? token.slice(0, 24));
  const filesRes = await fetch(`${FILES}?token=${encodeURIComponent(token)}`).catch(() => null);
  const filesBody = filesRes ? await filesRes.json().catch(() => ({})) as Record<string, unknown> : {};
  const mapped = mapHandoffImport(snapshot, filesBody);

  const { data: existing } = await admin.from("rhozeland_handoff_imports").select("pitch_id").eq("source_ref", sourceRef).maybeSingle();
  if (existing?.pitch_id) {
    // A second move must not create another pitch. If the first draft is still incomplete, fill the missing pieces.
    await fillDraft({ admin, userId: auth.userId, pitchId: existing.pitch_id, mapped });
    return jsonResponse({
      ok: true,
      pitch_id: existing.pitch_id,
      reused: true,
      title: mapped.title,
      summary: mapped.summary,
      cover: mapped.cover,
      video: mapped.video,
      milestones: mapped.milestones,
      roles: mapped.members,
      files: mapped.files.map((file) => ({ name: file.name, kind: file.kind })),
    });
  }

  const account = (snapshot.account ?? {}) as {
    email?: string;
    user_id?: string;
    name?: string;
    socials?: Record<string, string>;
    rewards?: { recent?: { kind?: string; points?: number; reference?: string; created_at?: string }[]; balance?: number };
    points_balance?: number;
  };
  await admin.from("rhozeland_account_links").upsert({
    user_id: auth.userId,
    rhozeland_user_id: String(account.user_id ?? claims.sub ?? email),
    email,
    display_name: account.name ?? null,
    socials: account.socials ?? {},
  });

  const recent = account.rewards?.recent ?? [];
  if (recent.length) {
    await admin.from("rhozeland_points_ledger").insert(recent.map((row) => ({
      user_id: auth.userId,
      points: Number(row.points ?? 0),
      kind: row.kind ?? "rhozeland",
      reference: row.reference ?? null,
      created_at: row.created_at ?? new Date().toISOString(),
    })));
  }

  const pitchRow = {
    creator_id: auth.userId,
    slug: slugFrom(mapped.title),
    title: mapped.title,
    summary: mapped.summary,
    cover: mapped.cover,
    goal_cad: mapped.goal_cad,
    deadline: mapped.deadline,
    rewards: [],
    tokenize_interest: false,
    status: "draft",
    rhozeland_seller: false,
    imported_from: "rhozeland",
    rhozeland_handoff_id: sourceRef,
    // Remember the imported description so a later refill can replace it only if it is still unedited.
    imported_summary_hash: await summaryHash(mapped.summary),
  };
  let inserted = await admin.from("pitches").insert(pitchRow).select("id").single();
  if (inserted.error && /imported_summary_hash/i.test(inserted.error.message ?? "")) {
    const { imported_summary_hash: _hash, ...withoutHash } = pitchRow;
    inserted = await admin.from("pitches").insert(withoutHash).select("id").single();
  }
  const pitch = inserted.data;
  if (inserted.error || !pitch) return fail(500, "import_failed", "The project did not import. Try again.");

  await admin.from("rhozeland_handoff_imports").insert({
    user_id: auth.userId,
    pitch_id: pitch.id,
    source_ref: sourceRef,
    status: "draft",
  });

  await writeMappedPieces({ admin, userId: auth.userId, pitchId: pitch.id, mapped });

  return jsonResponse({
    ok: true,
    pitch_id: pitch.id,
    title: mapped.title,
    summary: mapped.summary,
    cover: mapped.cover,
    video: mapped.video,
    milestones: mapped.milestones,
    roles: mapped.members,
    files: mapped.files.map((file) => ({ name: file.name, kind: file.kind })),
    points: account.points_balance ?? account.rewards?.balance ?? 0,
  });
});
