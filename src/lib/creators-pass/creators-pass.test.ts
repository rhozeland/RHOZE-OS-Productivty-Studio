import { describe, expect, it } from "vitest";
import {
  PASS_TRACKS,
  emptySignals,
  evaluateTrack,
  highlightActions,
  parsePassTrack,
  resolvePassTrack,
  verificationProgressLabel,
  type PassSignals,
} from "./index";

const signals = (patch: Partial<PassSignals>): PassSignals => ({ ...emptySignals(), ...patch });

describe("resolvePassTrack", () => {
  it("leaves an unset profile without a track of its own", () => {
    expect(resolvePassTrack(null)).toBeNull();
    expect(resolvePassTrack({})).toBeNull();
  });

  it("uses the shared account type, including the fan alias", () => {
    expect(resolvePassTrack({ user_type: "fan" })).toBe("supporter");
    expect(resolvePassTrack({ user_type: "creator" })).toBe("creator");
    expect(resolvePassTrack({ account_type: "brand", user_type: "fan" })).toBe("brand");
    expect(resolvePassTrack({ primary_role: "investor" })).toBe("supporter");
    expect(resolvePassTrack({ user_type: "creator", primary_role: "investor" })).toBe("creator");
  });

  it("rejects unknown track query values and maps fan to supporter", () => {
    expect(parsePassTrack("brand")).toBe("brand");
    expect(parsePassTrack("fan")).toBe("supporter");
    expect(parsePassTrack("ADMIN")).toBeNull();
    expect(parsePassTrack("investor")).toBeNull();
    expect(parsePassTrack(null)).toBeNull();
  });
});

describe("track catalog", () => {
  it("defines exactly the four account tracks", () => {
    expect(PASS_TRACKS.map((track) => track.id)).toEqual(["supporter", "creator", "brand", "investor"]);
  });

  it("covers each role's earn actions, perks, and badges", () => {
    const textOf = (id: "supporter" | "creator" | "brand" | "investor") => {
      const track = PASS_TRACKS.find((item) => item.id === id)!;
      return [
        ...track.actions.map((action) => action.label),
        ...track.perks.map((perk) => perk.label),
        ...track.badges.map((badge) => badge.name),
      ].join(" | ").toLowerCase();
    };

    const fan = textOf("supporter");
    for (const phrase of [
      "follow creators",
      "engage with creator content",
      "share projects and releases",
      "back creator projects",
      "refer friends",
      "supporter badges",
      "loyalty rewards",
    ]) {
      expect(fan).toContain(phrase);
    }

    const creator = textOf("creator");
    for (const phrase of [
      "complete profile and portfolio",
      "refer friends",
      "publish projects",
      "project updates",
      "upload creative works",
      "project milestones",
      "collaborate with other creators",
      "verified reviews",
      "promotion credits",
      "brand opportunities",
      "creator analytics",
      "portfolio set",
    ]) {
      expect(creator).toContain(phrase);
    }

    const brand = textOf("brand");
    for (const phrase of [
      "complete profile",
      "refer friends",
      "job opportunities",
      "hire creators",
      "creator campaigns",
      "sponsor creator projects",
      "brand collaborations",
      "resources or services",
      "creator partnerships",
      "brand analytics",
      "featured brand placement",
      "hiring",
    ]) {
      expect(brand).toContain(phrase);
    }

    const investor = textOf("investor");
    for (const phrase of [
      "investor profile",
      "required verification",
      "refer friends",
      "discover eligible projects",
      "save investment opportunities",
      "complete investment",
      "track portfolio",
      "investor achievement badges",
      "investor reports",
      "verified",
    ]) {
      expect(investor).toContain(phrase);
    }
  });

  it("keeps action ids unique inside each track", () => {
    for (const track of PASS_TRACKS) {
      const ids = track.actions.map((action) => action.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("evaluateTrack", () => {
  it("caps repeatable actions and pays a threshold only when it is met", () => {
    const fan = evaluateTrack("supporter", signals({ follows: 40, engagements: 3, verifiedSupports: 0 }), true);
    const follows = fan.actions.find((row) => row.action.id === "follow-creators")!;
    expect(follows.current).toBe(10);
    expect(follows.earned).toBe(50);
    expect(follows.complete).toBe(true);

    const loyalty = fan.actions.find((row) => row.action.id === "loyalty-rewards")!;
    expect(loyalty.earned).toBe(0);
    expect(loyalty.complete).toBe(false);
    expect(fan.badges.find((badge) => badge.badge.id === "fan-first-follow")?.earned).toBe(true);
    expect(fan.badges.find((badge) => badge.badge.id === "fan-loyal")?.earned).toBe(false);
    expect(fan.perks.find((perk) => perk.perk.id === "fan-loyalty")?.unlocked).toBe(false);
    expect(fan.perks.find((perk) => perk.perk.id === "fan-badges")?.unlocked).toBe(false);
  });

  it("opens supporter perks from a real backing, not from a preview of another track", () => {
    const activity = signals({ backings: 2, verifiedSupports: 1, follows: 4 });
    const own = evaluateTrack("supporter", activity, true);
    expect(own.perks.find((perk) => perk.perk.id === "fan-badges")?.unlocked).toBe(true);
    expect(own.perks.find((perk) => perk.perk.id === "fan-loyalty")?.unlocked).toBe(true);
    expect(own.badges.find((badge) => badge.badge.id === "fan-supporter")?.earned).toBe(true);

    const preview = evaluateTrack("brand", activity, false);
    expect(preview.live).toBe(false);
    expect(preview.earnedPoints).toBe(0);
    expect(preview.badges.every((badge) => !badge.earned)).toBe(true);
    expect(preview.perks.every((perk) => !perk.unlocked)).toBe(true);
    expect(preview.totalPoints).toBeGreaterThan(0);
  });

  it("holds investor reports until verification clears", () => {
    const pending = evaluateTrack("investor", signals({
      referrals: 3,
      savedOpportunities: 5,
      investments: 1,
      verification: 1,
    }), true);
    const reports = pending.perks.find((perk) => perk.perk.id === "investor-reports")!;
    expect(reports.unlocked).toBe(false);
    expect(reports.lockedBecause.toLowerCase()).toContain("verification");
    expect(pending.actions.find((row) => row.action.id === "investor-verification")?.earned).toBe(0);
    expect(verificationProgressLabel(1)).toBe("In review");

    const cleared = evaluateTrack("investor", signals({
      referrals: 3,
      verification: 2,
      investments: 1,
    }), true);
    expect(cleared.perks.find((perk) => perk.perk.id === "investor-reports")?.unlocked).toBe(true);
    expect(cleared.badges.find((badge) => badge.badge.id === "investor-verified")?.earned).toBe(true);
    expect(cleared.perks.find((perk) => perk.perk.id === "investor-badges")?.unlocked).toBe(true);
  });

  it("does not count untracked discovery toward the point total", () => {
    const investor = PASS_TRACKS.find((track) => track.id === "investor")!;
    const discover = investor.actions.find((action) => action.id === "discover-projects")!;
    expect(discover.tracked).toBe(false);
    const scored = evaluateTrack("investor", emptySignals(), true);
    expect(scored.actions.find((row) => row.action.id === "discover-projects")?.earned).toBe(0);
    const achievable = investor.actions
      .filter((action) => action.tracked && action.points > 0)
      .reduce((sum, action) => sum + (action.mode === "per_unit" ? action.points * action.cap : action.points), 0);
    expect(scored.totalPoints).toBe(achievable);
  });

  it("unlocks featured placement from an existing placement before the point goal", () => {
    const early = evaluateTrack("brand", signals({ featuredPlacement: 1 }), true);
    expect(early.perks.find((perk) => perk.perk.id === "brand-featured")?.unlocked).toBe(true);
    expect(early.earnedPoints).toBe(0);
  });

  it("highlights three tracked actions for the signed-in track", () => {
    expect(highlightActions("creator", 3).map((action) => action.id)).toEqual([
      "refer-friends",
      "milestones",
      "project-updates",
    ]);
    expect(highlightActions("supporter", 3)).toHaveLength(3);
    expect(highlightActions("supporter", 3).every((action) => action.tracked)).toBe(true);
  });

  it("keeps accounts without a selected track safe without assigning them another track", () => {
    expect(highlightActions(null)).toEqual([]);
    expect(highlightActions(undefined)).toEqual([]);
  });
});
