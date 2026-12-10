/**
 * Dry-run by default. Builds DevNet transfer instructions from the treasury.
 * Does not sign and does not read the payer secret into the response.
 * BACKER_DEVNET_PAYER_SECRET stays in Supabase secrets for a later broadcast step.
 */
import { planPayout, transferInstruction, type SplitInput } from "../_shared/collab-payout.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";

const TREASURY = "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = await requireUser(req);
    if ("response" in auth) return auth.response;

    const body = await req.json().catch(() => ({}));
    const projectId = String(body.project_id ?? "");
    if (!projectId) return jsonResponse({ error: "project_id is required" }, 400);
    const dryRun = body.dry_run !== false;

    const admin = serviceClient();
    const { data: project } = await admin
      .from("projects")
      .select("id, user_id, title, devnet_treasury, collab_platform_fee_bps")
      .eq("id", projectId)
      .maybeSingle();
    if (!project) return jsonResponse({ error: "Project not found" }, 404);

    const { data: isAdmin } = await admin.rpc("has_role", { _user_id: auth.userId, _role: "admin" });
    if (project.user_id !== auth.userId && !isAdmin) {
      return jsonResponse({ error: "Only the creator or a Rhozeland admin can run a payout" }, 403);
    }

    const { data: backingRows } = await admin
      .from("backings")
      .select("lamports")
      .eq("project_id", projectId)
      .eq("status", "verified")
      .eq("network", "devnet");
    const poolLamports = (backingRows ?? []).reduce((sum: number, row: { lamports: number }) => sum + Number(row.lamports), 0);
    if (poolLamports <= 0) return jsonResponse({ error: "This project has no verified DevNet backings" }, 400);

    const { data: splitRows } = await admin
      .from("project_collab_splits")
      .select("member_id, percent, project_members(wallet, display_name)")
      .eq("project_id", projectId);
    const splits: SplitInput[] = (splitRows ?? []).map((row: { member_id: string; percent: number }) => ({
      memberId: row.member_id,
      percent: Number(row.percent),
    }));

    const feeBps = Number(project.collab_platform_fee_bps ?? 0);
    const plan = planPayout(poolLamports, feeBps, splits);
    const treasury = project.devnet_treasury || TREASURY;
    const instructions = plan.shares.map((share, index) => {
      const wallet = splitRows?.[index]?.project_members?.wallet ?? null;
      return {
        ...transferInstruction(treasury, wallet || "WALLET_NOT_SET", share.lamports),
        member_id: share.memberId,
        percent: share.percent,
        ready: !!wallet,
      };
    });

    const { data: run, error } = await admin.from("payout_runs").insert({
      project_id: projectId,
      created_by: auth.userId,
      dry_run: dryRun,
      pool_lamports: plan.poolLamports,
      fee_bps: plan.feeBps,
      fee_lamports: plan.feeLamports,
      distributable_lamports: plan.distributableLamports,
      treasury,
      network: "devnet",
      status: dryRun ? "dry_run" : "instructions_only",
    }).select("id").single();
    if (error) throw error;

    for (const share of plan.shares) {
      const wallet = splitRows?.find((row: { member_id: string }) => row.member_id === share.memberId)?.project_members?.wallet ?? null;
      await admin.from("payout_lines").insert({
        run_id: run.id,
        member_id: share.memberId,
        percent: share.percent,
        lamports: share.lamports,
        destination: wallet,
      });
    }

    return jsonResponse({
      run_id: run.id,
      dry_run: dryRun,
      network: "devnet",
      treasury,
      fee_bps: plan.feeBps,
      fee_lamports: plan.feeLamports,
      distributable_lamports: plan.distributableLamports,
      instructions,
      note: dryRun
        ? "Dry run. No DevNet transfer was signed or sent."
        : "Instructions only. The DevNet payer key stays in Supabase secrets and was not used.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not build the payout";
    const status = /sum to 100|split|fee|pool|lamports/i.test(message) ? 400 : 500;
    if (status === 500) console.error("run-collab-payout", message);
    return jsonResponse({ error: status === 400 ? message : "Could not build the payout" }, status);
  }
});

