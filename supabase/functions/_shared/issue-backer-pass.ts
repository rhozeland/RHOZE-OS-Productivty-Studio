/**
 * Issues a DevNet pass record after a backing is verified.
 * on_chain_mint stays empty. A later minter can fill that column.
 * This file never talks to mainnet and never signs a transaction.
 */

type Admin = { from: (table: string) => any };

export async function issueBackerPass(
  admin: Admin,
  backing: { id: string; project_id: string; backer_id: string; amount_sol: number | string },
  wallet: string | null,
): Promise<{ pass_id: string | null; skipped: string | null }> {
  if (!wallet) return { pass_id: null, skipped: "No wallet on the DevNet transfer" };

  const { data: existing } = await admin
    .from("backer_passes")
    .select("id")
    .eq("backing_id", backing.id)
    .maybeSingle();
  if (existing?.id) return { pass_id: existing.id, skipped: null };

  const { data: tiers } = await admin
    .from("backer_pass_tiers")
    .select("id, price_sol, supply")
    .eq("project_id", backing.project_id)
    .order("price_sol", { ascending: false });

  const paid = Number(backing.amount_sol);
  const tier = (tiers ?? []).find((row: { price_sol: number | string }) => Number(row.price_sol) <= paid + 1e-9);
  if (!tier) return { pass_id: null, skipped: "No pass tier matches this backing" };

  if (tier.supply != null) {
    const { count } = await admin
      .from("backer_passes")
      .select("id", { count: "exact", head: true })
      .eq("tier_id", tier.id)
      .eq("status", "issued");
    if ((count ?? 0) >= tier.supply) return { pass_id: null, skipped: "Pass supply is used up" };
  }

  const { data, error } = await admin
    .from("backer_passes")
    .insert({
      project_id: backing.project_id,
      tier_id: tier.id,
      backer_id: backing.backer_id,
      backing_id: backing.id,
      wallet,
      network: "devnet",
      status: "issued",
      // Hook for a later DevNet token mint. Leave null until that minter exists.
      on_chain_mint: null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { pass_id: null, skipped: "Pass already issued for this backing" };
    return { pass_id: null, skipped: "Pass record was not written" };
  }
  return { pass_id: data.id, skipped: null };
}

