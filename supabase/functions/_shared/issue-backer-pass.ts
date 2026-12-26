/**
 * Issues a Backer Pass after a confirmed pledge or a verified backing.
 * On mainnet, a memo receipt is written when BACKER_PASS_SIGNER_SECRET is set.
 * Tests and first deploys skip the chain write and still store the pass row.
 */
import { anchorBackerPass, passNetwork } from "./anchor-backer-pass.ts";

type Admin = { from: (table: string) => any };

export type PassIssue = { pass_id: string | null; skipped: string | null; on_chain_mint: string | null };

type Backing = { id: string; project_id: string; backer_id: string; amount_sol: number | string };

type PledgePass = {
  pledgeId: string;
  pitchId: string;
  backerId: string;
  amountCad: number;
  wallet: string | null;
};

async function existingPass(admin: Admin, column: "backing_id" | "pledge_id", id: string): Promise<string | null> {
  const { data } = await admin.from("backer_passes").select("id").eq(column, id).maybeSingle();
  return data?.id ?? null;
}

async function matchingTier(admin: Admin, projectId: string, paidSol: number): Promise<{ id: string; supply: number | null } | null> {
  const { data: tiers } = await admin
    .from("backer_pass_tiers")
    .select("id, price_sol, supply")
    .eq("project_id", projectId)
    .order("price_sol", { ascending: false });
  const tier = (tiers ?? []).find((row: { price_sol: number | string }) => Number(row.price_sol) <= paidSol + 1e-9);
  return tier ?? null;
}

async function supplyLeft(admin: Admin, tier: { id: string; supply: number | null }): Promise<boolean> {
  if (tier.supply == null) return true;
  const { count } = await admin
    .from("backer_passes")
    .select("id", { count: "exact", head: true })
    .eq("tier_id", tier.id)
    .eq("status", "issued");
  return (count ?? 0) < tier.supply;
}

async function writePass(admin: Admin, row: Record<string, unknown>): Promise<PassIssue> {
  const { data, error } = await admin.from("backer_passes").insert(row).select("id").single();
  if (error) {
    if (error.code === "23505") return { pass_id: null, skipped: "Pass already issued for this backing", on_chain_mint: null };
    return { pass_id: null, skipped: "Pass record was not written", on_chain_mint: null };
  }
  return { pass_id: data.id, skipped: null, on_chain_mint: (row.on_chain_mint as string | null) ?? null };
}

/** DevNet / Backer desk path. Still used by verify-backer-settlement for SOL backings. */
export async function issueBackerPass(
  admin: Admin,
  backing: Backing,
  wallet: string | null,
): Promise<{ pass_id: string | null; skipped: string | null }> {
  if (!wallet) return { pass_id: null, skipped: "No wallet on the DevNet transfer" };
  const already = await existingPass(admin, "backing_id", backing.id);
  if (already) return { pass_id: already, skipped: null };

  const paid = Number(backing.amount_sol);
  const tier = await matchingTier(admin, backing.project_id, paid);
  if (!tier) return { pass_id: null, skipped: "No pass tier matches this backing" };
  if (!(await supplyLeft(admin, tier))) return { pass_id: null, skipped: "Pass supply is used up" };

  const written = await writePass(admin, {
    project_id: backing.project_id,
    tier_id: tier.id,
    backer_id: backing.backer_id,
    backing_id: backing.id,
    wallet,
    network: "devnet",
    status: "issued",
    on_chain_mint: null,
  });
  return { pass_id: written.pass_id, skipped: written.skipped };
}

/**
 * Pitch path for Square card pledges and USDC pledges.
 * A missing wallet is stored as the backer id so Square fans still get a pass.
 */
export async function issuePassForPledge(admin: Admin, pledge: PledgePass): Promise<PassIssue> {
  const already = await existingPass(admin, "pledge_id", pledge.pledgeId);
  if (already) return { pass_id: already, skipped: null, on_chain_mint: null };

  const network = passNetwork();
  let mint: string | null = null;
  try {
    mint = await anchorBackerPass({
      pitchId: pledge.pitchId,
      pledgeId: pledge.pledgeId,
      backerId: pledge.backerId,
      amountCad: pledge.amountCad,
    });
  } catch {
    // A chain miss must not undo a paid pledge. The pass row still unlocks Backstage.
    mint = null;
  }

  return writePass(admin, {
    project_id: pledge.pitchId,
    pitch_id: pledge.pitchId,
    pledge_id: pledge.pledgeId,
    tier_id: null,
    backer_id: pledge.backerId,
    backing_id: null,
    wallet: pledge.wallet || pledge.backerId,
    network,
    status: "issued",
    on_chain_mint: mint,
  });
}

/** Load a paid pledge and issue its pass. Used by Square webhook and USDC verify. */
export async function issuePassForPaidPledge(admin: Admin, pledgeId: string, wallet: string | null): Promise<PassIssue> {
  const { data: pledge } = await admin
    .from("pledges")
    .select("id, pitch_id, backer_id, amount_cad, status")
    .eq("id", pledgeId)
    .maybeSingle();
  if (!pledge) return { pass_id: null, skipped: "Pledge not found", on_chain_mint: null };
  if (pledge.status !== "paid") return { pass_id: null, skipped: "Pledge is not paid", on_chain_mint: null };
  return issuePassForPledge(admin, {
    pledgeId: pledge.id,
    pitchId: pledge.pitch_id,
    backerId: pledge.backer_id,
    amountCad: Number(pledge.amount_cad) || 0,
    wallet,
  });
}
