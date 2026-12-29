import { describe, expect, it } from "vitest";
import {
  AGREEMENT_V1,
  AGREEMENT_V2,
  AGREEMENT_V3,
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
  it("counts only paid pledges toward the public total", () => {
    const pledges = [
      { amountCad: 100, status: "paid", backerId: "a" },
      { amountCad: 50, status: "pending", backerId: "b" },
      { amountCad: 80, status: "pledged", backerId: "c" },
      { amountCad: 20, status: "refunded", backerId: "a" },
    ];
    expect(countsTowardGoal("paid")).toBe(true);
    expect(countsTowardGoal("pending")).toBe(false);
    expect(pledgedTotal(pledges)).toBe(100);
    expect(backerCount(pledges)).toBe(1);
    expect(pitchProgress(pledges, 1000)).toEqual({ totalPledged: 100, backerCount: 1, percent: 10 });
    expect(progressPercent(5000, 1000)).toBe(100);
    expect(progressPercent(10, 0)).toBe(0);
  });

  it("funds a live pitch that met the goal at the deadline", () => {
    const result = closePitch({
      ...live,
      pledges: [{ amountCad: 1000, status: "paid" }],
    });
    expect(result.status).toBe("funded");
    expect(result.pledgeStatus("paid")).toBe("paid");
  });

  it("misses a short pitch and leaves the card refund to Square", () => {
    const result = closePitch({
      ...live,
      pledges: [
        { amountCad: 400, status: "paid" },
        { amountCad: 100, status: "pending" },
      ],
    });
    expect(result.status).toBe("missed");
    expect(result.pledgeStatus("paid")).toBe("paid");
    expect(result.pledgeStatus("pending")).toBe("pending");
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
    expect(AGREEMENT_V2).not.toMatch(/—|–/);
    expect(AGREEMENT_V3).not.toMatch(/—|–/);
    expect(AGREEMENT_V3).toContain("Rhozeland Manifesto Design Inc. is the seller");
    expect(AGREEMENT_V3).toContain("USDC");
    expect(AGREEMENT_V3).toContain("HST");
    expect(AGREEMENT_V3).not.toContain("milestone by milestone");
    expect(AGREEMENT_V3).toContain("not a security");
  });
});
