import { describe, expect, it } from "vitest";
import { milestoneAmount, milestoneProgress, payoutSplit, topReward } from "@/lib/pitch-milestones";

describe("milestones and payout split", () => {
  it("fills the phase bar from delivered and verified work", () => {
    const progress = milestoneProgress([
      { phase: "Pre-production", title: "Plan", status: "delivered", sortOrder: 0 },
      { phase: "Production", title: "Build", status: "in_progress", sortOrder: 1 },
      { phase: "Release", title: "Drop", status: "verified", sortOrder: 2 },
      { phase: "Distribution", title: "Send", status: "planned", sortOrder: 3 },
    ]);
    expect(progress).toEqual({ total: 4, delivered: 2, verified: 1, percent: 50 });
  });

  it("uses a percent of the goal when the milestone has no dollar amount", () => {
    expect(milestoneAmount({ phase: "Release", title: "Drop", status: "planned", percentOfGoal: 25 }, 800)).toBe(200);
    expect(milestoneAmount({ phase: "Release", title: "Drop", status: "planned", amountCad: 90 }, 800)).toBe(90);
  });

  it("splits a receipt across the team in CAD and SOL", () => {
    const lines = payoutSplit(1000, [
      { name: "Rhozeland", role: "Creative house", splitPercent: 60 },
      { name: "JSAL", role: "Artist", splitPercent: 40 },
    ], 200);
    expect(lines[0]).toMatchObject({ cad: 600, sol: 3 });
    expect(lines[1]).toMatchObject({ cad: 400, sol: 2 });
    expect(payoutSplit(50, [], null)[0]).toMatchObject({ name: "Creator", cad: 50, sol: null });
  });

  it("picks the lowest tier as the top reward", () => {
    expect(topReward([{ name: "Print", minCad: 50 }, { name: "Note", minCad: 10 }])).toBe("Note");
    expect(topReward([])).toBeNull();
  });
});
