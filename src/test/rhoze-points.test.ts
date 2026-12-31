import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOYALTY_COPY } from "@/lib/loyalty-wallet";
import { REWARDS_CATALOG } from "@/lib/rewards-catalog";

describe("Rhoze points", () => {
  it("gives points no cash value and drops buy and withdraw promises", () => {
    expect(LOYALTY_COPY).toContain("no cash value");
    expect(LOYALTY_COPY).not.toMatch(/withdraw to any Solana wallet/i);
    expect(REWARDS_CATALOG.every((item) => !item.amount.includes("$RHOZE"))).toBe(true);
    const shop = readFileSync("src/pages/CreditShopPage.tsx", "utf8");
    expect(shop).not.toContain("Buy $RHOZE");
    expect(shop).not.toContain("BuyRhozeSection");
    const vault = readFileSync("src/pages/VaultRoomPage.tsx", "utf8");
    expect(vault).not.toContain("How cash out works");
    expect(vault).toContain("cannot be withdrawn");
  });

  it("keeps unapproved rewards pending", () => {
    const sql = readFileSync("supabase/migrations/20261230020000_rhoze_points_no_auto_award.sql", "utf8");
    expect(sql).toContain("NEW.status := 'pending'");
    expect(sql).toContain("Rewards stay pending until an admin reviews them.");
  });
});
