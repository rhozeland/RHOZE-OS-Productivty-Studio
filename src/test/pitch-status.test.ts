import { describe, expect, it } from "vitest";
import {
  AGREEMENT_V1,
  backerCount,
  closePitch,
  countsTowardGoal,
  daysLeftLabel,
  pitchProgress,
  pledgedTotal,
  progressPercent,
} from "@/lib/pitch-status";

const live = {
  status: "live" as const,
  deadline: "2026-12-01T00:00:00Z",
  now: "2026-12-15T00:00:00Z",
  goalCad: 1000,
};

describe("pitch progress and status", () => {
  it("counts pledged and fulfilled amounts, and ignores the rest", () => {
    const pledges = [
      { amountCad: 100, status: "pledged", backerId: "a" },
      { amountCad: 50, status: "fulfilled", backerId: "b" },
      { amountCad: 80, status: "refund_due", backerId: "c" },
      { amountCad: 20, status: "cancelled", backerId: "a" },
    ];
    expect(countsTowardGoal("pledged")).toBe(true);
    expect(pledgedTotal(pledges)).toBe(150);
    expect(backerCount(pledges)).toBe(2);
    expect(pitchProgress(pledges, 1000)).toEqual({ totalPledged: 150, backerCount: 2, percent: 15 });
    expect(progressPercent(5000, 1000)).toBe(100);
    expect(progressPercent(10, 0)).toBe(0);
  });

  it("funds a live pitch that met the goal at the deadline", () => {
    const result = closePitch({
      ...live,
      pledges: [{ amountCad: 1000, status: "pledged" }],
    });
    expect(result.status).toBe("funded");
    expect(result.pledgeStatus("pledged")).toBe("pledged");
  });

  it("misses a short pitch and marks open pledges refund due", () => {
    const result = closePitch({
      ...live,
      pledges: [
        { amountCad: 400, status: "pledged" },
        { amountCad: 100, status: "fulfilled" },
      ],
    });
    expect(result.status).toBe("missed");
    expect(result.pledgeStatus("pledged")).toBe("refund_due");
    expect(result.pledgeStatus("fulfilled")).toBe("fulfilled");
    expect(result.pledgeStatus("cancelled")).toBe("cancelled");
  });

  it("leaves a pitch alone before the deadline, and leaves cancelled pitches alone", () => {
    const early = closePitch({ ...live, now: "2026-11-01T00:00:00Z", pledges: [] });
    expect(early.status).toBe("live");
    const cancelled = closePitch({ ...live, status: "cancelled", pledges: [] });
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.pledgeStatus("pledged")).toBe("pledged");
  });

  it("talks about days left without an em dash", () => {
    expect(daysLeftLabel("2026-12-16T00:00:00Z", new Date("2026-12-15T00:00:00Z"))).toBe("1 day left");
    expect(daysLeftLabel("2026-12-14T00:00:00Z", new Date("2026-12-15T00:00:00Z"))).toBe("Ended");
    expect(AGREEMENT_V1).not.toMatch(/—|–/);
    expect(AGREEMENT_V1).toContain("not a purchase");
    expect(AGREEMENT_V1).toContain("not investments");
  });
});
