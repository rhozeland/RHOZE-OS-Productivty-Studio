/**
 * Receive a rhozeland.com signed link on the server.
 * The token is not spent until the signed-in confirmed email matches.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { maskEmail, readHandoffToken } from "../_shared/handoff-jwt.ts";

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

  const snapshot = packet.snapshot as {
    source_ref?: string;
    project?: { title?: string; summary?: string; cover_url?: string | null; creator_name?: string };
    pitch?: { goal_cad?: number | null };
    roadmap?: { title?: string; due_on?: string | null }[];
    account?: { email?: string; user_id?: string; name?: string; socials?: Record<string, string>; rewards?: { recent?: { kind?: string; points?: number; reference?: string; created_at?: string }[]; balance?: number }; points_balance?: number };
    files?: { id?: string; name?: string; kind?: string; url?: string }[];
  };

  const sourceRef = String(snapshot.source_ref ?? claims.jti ?? token.slice(0, 24));
  const { data: existing } = await admin.from("rhozeland_handoff_imports").select("pitch_id").eq("source_ref", sourceRef).maybeSingle();
  if (existing?.pitch_id) {
    return jsonResponse({ ok: true, pitch_id: existing.pitch_id, reused: true });
  }

  const account = snapshot.account ?? {};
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

  const title = snapshot.project?.title?.trim() || "Imported project";
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 90);
  const { data: pitch, error } = await admin.from("pitches").insert({
    creator_id: auth.userId,
    slug: slugFrom(title),
    title,
    summary: snapshot.project?.summary ?? "",
    cover: snapshot.project?.cover_url ?? null,
    goal_cad: 1,
    deadline: deadline.toISOString(),
    rewards: [],
    tokenize_interest: false,
    status: "draft",
    rhozeland_seller: false,
    imported_from: "rhozeland",
    rhozeland_handoff_id: sourceRef,
  }).select("id").single();
  if (error || !pitch) return fail(500, "import_failed", "The project did not import. Try again.");

  await admin.from("rhozeland_handoff_imports").insert({
    user_id: auth.userId,
    pitch_id: pitch.id,
    source_ref: sourceRef,
    status: "draft",
  });

  // Copy ticked files when rhozeland.com can sign download links.
  const filesRes = await fetch(`${FILES}?token=${encodeURIComponent(token)}`).catch(() => null);
  const filesBody = filesRes ? await filesRes.json().catch(() => ({})) as { files?: { id?: string; name?: string; kind?: string; url?: string; size?: number }[] } : {};
  const files = filesBody.files ?? snapshot.files ?? [];
  for (const file of files.slice(0, 40)) {
    let storagePath: string | null = null;
    let status = "listed";
    if (file.url && /^https:\/\//i.test(file.url)) {
      try {
        const blob = await fetch(file.url);
        if (blob.ok) {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (bytes.byteLength <= 200 * 1024 * 1024) {
            storagePath = `${auth.userId}/${pitch.id}/${file.name ?? file.id ?? "file"}`;
            const uploaded = await admin.storage.from("rhozeland-imports").upload(storagePath, bytes, { upsert: true });
            status = uploaded.error ? "failed" : "copied";
            if (uploaded.error) storagePath = null;
          }
        } else status = "failed";
      } catch {
        status = "failed";
      }
    }
    await admin.from("pitch_import_files").insert({
      pitch_id: pitch.id,
      user_id: auth.userId,
      source_id: file.id ?? null,
      name: file.name ?? "File",
      kind: file.kind ?? "file",
      size_bytes: file.size ?? null,
      storage_path: storagePath,
      status,
    });
  }

  return jsonResponse({
    ok: true,
    pitch_id: pitch.id,
    title,
    summary: snapshot.project?.summary ?? "",
    cover: snapshot.project?.cover_url ?? null,
    points: account.points_balance ?? account.rewards?.balance ?? 0,
  });
});
