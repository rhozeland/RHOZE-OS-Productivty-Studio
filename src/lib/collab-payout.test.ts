/**
 * Locks the collab payout rule: fee first, then percents, with no leftover lamports.
 */
import { describe, expect, it } from "vitest";
import { planPayout, transferInstruction } from "@/lib/collab-payout";

describe("planPayout", () => {
  it("takes a zero fee and splits the whole pool", () => {
    const plan = planPayout(1_000_000_000, 0, [
      { memberId: "a", percent: 60 },
      { memberId: "b", percent: 40 },
    ]);
    expect(plan.feeLamports).toBe(0);
    expect(plan.shares.map((row) => row.lamports)).toEqual([600_000_000, 400_000_000]);
  });

  it("applies the platform fee before the collaborator percents", () => {
    const plan = planPayout(1_000_000_000, 100, [
      { memberId: "a", percent: 60 },
      { memberId: "b", percent: 40 },
    ]);
    expect(plan.feeLamports).toBe(10_000_000);
    expect(plan.distributableLamports).toBe(990_000_000);
    expect(plan.shares[0].lamports + plan.shares[1].lamports).toBe(990_000_000);
    expect(plan.shares[0].lamports).toBe(594_000_000);
  });

  it("gives the rounding remainder to the last collaborator", () => {
    const plan = planPayout(100, 0, [
      { memberId: "a", percent: 33.33 },
      { memberId: "b", percent: 33.33 },
      { memberId: "c", percent: 33.34 },
    ]);
    const total = plan.shares.reduce((sum, row) => sum + row.lamports, 0);
    expect(total).toBe(100);
  });

  it("rejects a split list that does not add to 100", () => {
    expect(() => planPayout(1000, 0, [{ memberId: "a", percent: 40 }])).toThrow(/100/);
  });

  it("describes an unsigned DevNet transfer", () => {
    const ix = transferInstruction("Treasury", "Collab", 10);
    expect(ix.network).toBe("devnet");
    expect(ix.lamports).toBe(10);
  });
});
