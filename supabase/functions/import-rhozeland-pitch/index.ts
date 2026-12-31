/**
 * One-time import from rhozeland.com.
 * Authorization is the raw-body HMAC in X-Rhozeos-Signature.
 * The contract is docs/ACCOUNTS_AND_HANDOFF.md.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";
import {
  teamToMembers,
  validateHandoffBody,
  verifySignedBody,
  type HandoffBody,
} from "../_shared/rhozeland-handoff.ts";

function fail(status: number, error: string, message: string, extra: Record<string, unknown> = {}) {
  return jsonResponse({ ok: false, error, message, ...extra }, status);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return fail(405, "validation", "Send a POST request.");

  try {
    const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
    const raw = await req.text();
    const signature = req.headers.get("x-rhozeos-signature") ?? "";
    if (!secret || !(await verifySignedBody(secret, raw, signature))) {
      return fail(401, "invalid_signature", "The handoff signature does not match.");
    }

    const body = JSON.parse(raw) as HandoffBody;
    const problem = validateHandoffBody(body);
    if (problem === "email_not_verified") {
      return fail(400, problem, "The rhozeland.com email is not verified.");
    }
    if (problem === "expired") {
      return fail(400, problem, "This handoff has expired. Sign it again.");
    }
    if (problem) {
      return fail(400, problem, "The handoff body is missing a required field.");
    }

    const admin = serviceClient();
    const { data: used } = await admin.from("handoff_uses").select("pitch_id").eq("handoff_id", body.handoff_id).maybeSingle();
    if (used?.pitch_id) {
      return jsonResponse({
        ok: true,
        pitch_id: used.pitch_id,
        pitch_path: `/pitch/${used.pitch_id}`,
        editor_path: `/pitch/${used.pitch_id}`,
        reused: true,
        created_user: false,
        action_link: null,
      });
    }

    const email = body.account.email.trim().toLowerCase();
    const { data: existingId, error: lookupError } = await admin.rpc("find_auth_user_by_email", { p_email: email });
    if (lookupError) throw lookupError;

    let userId = typeof existingId === "string" ? existingId : null;
    let createdUser = false;
    if (!userId) {
      const created = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { display_name: body.account.display_name ?? "" },
      });
      if (created.error || !created.data.user) throw created.error ?? new Error("create user failed");
      userId = created.data.user.id;
      createdUser = true;
    }

    const { error: linkError } = await admin.rpc("link_rhozeland_account", {
      p_user_id: userId,
      p_external_user_id: body.account.rhozeland_user_id,
      p_email: email,
      p_created: createdUser,
      p_display_name: body.account.display_name ?? "",
    });
    if (linkError) throw linkError;

    const project = body.project;
    const handoffRow = {
      title: project.title.trim(),
      cover_url: project.cover_url ?? null,
      creator_name: body.account.display_name ?? null,
      pitch: project.summary ?? "",
      // Leave a blank goal unset. A placeholder CA$1 would look like backing is open.
      goal_cad: project.goal_cad && project.goal_cad > 0 ? project.goal_cad : null,
      slug: project.release_id,
      published: false,
      source: "rhozeland",
      external_project_id: project.release_id,
      source_url: project.source_url ?? null,
      team: teamToMembers(project.team),
      roadmap: project.roadmap ?? [],
    };

    const { data: existingHandoff } = await admin
      .from("distribution_handoffs")
      .select("id, pitch_id")
      .eq("external_project_id", project.release_id)
      .maybeSingle();

    let handoffId = existingHandoff?.id as string | undefined;
    if (!handoffId) {
      const inserted = await admin.from("distribution_handoffs").insert(handoffRow).select("id").single();
      if (inserted.error) throw inserted.error;
      handoffId = inserted.data.id as string;
    } else if (!existingHandoff?.pitch_id) {
      const updated = await admin.from("distribution_handoffs").update(handoffRow).eq("id", handoffId);
      if (updated.error) throw updated.error;
    }

    const imported = await admin.rpc("import_pitch_from_handoff", {
      p_handoff_id: handoffId,
      p_creator_id: userId,
      p_roadmap: project.roadmap ?? [],
      p_team: teamToMembers(project.team),
    });
    if (imported.error || !imported.data) throw imported.error ?? new Error("import failed");
    const pitchId = imported.data as string;

    if (project.story || project.cultural_context || project.contribution) {
      await admin.from("pitches").update({
        story: project.story ?? null,
        cultural_context: project.cultural_context ?? null,
        contribution: project.contribution ?? null,
      }).eq("id", pitchId).eq("status", "draft");
    }

    const marked = await admin.from("handoff_uses").insert({
      handoff_id: body.handoff_id,
      pitch_id: pitchId,
      rhozeos_user_id: userId,
    });
    if (marked.error && marked.error.code !== "23505") throw marked.error;

    let actionLink: string | null = null;
    if (body.deliver_sign_in) {
      const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
      actionLink = link.data?.properties?.action_link ?? null;
    }

    return jsonResponse({
      ok: true,
      pitch_id: pitchId,
      pitch_path: `/pitch/${pitchId}`,
      editor_path: `/pitch/${pitchId}`,
      rhozeos_user_id: userId,
      created_user: createdUser,
      reused: false,
      action_link: actionLink,
    });
  } catch (err) {
    console.error("import-rhozeland-pitch", err instanceof Error ? err.message : "error");
    return fail(500, "import_failed", "The import did not finish. Nothing was published.");
  }
});
