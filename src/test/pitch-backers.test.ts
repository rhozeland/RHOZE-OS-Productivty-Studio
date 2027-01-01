import { describe, expect, it } from "vitest";
import { backerCountLabel, publicBackerFrom, publicBackerName } from "@/lib/pitch-backers";

describe("public backer copy", () => {
  it("prints a real count and a clean empty state", () => {
    expect(backerCountLabel(0)).toBe("No backers yet");
    expect(backerCountLabel(1)).toBe("1 backer");
    expect(backerCountLabel(12)).toBe("12 backers");
  });

  it("never invents a supporter name", () => {
    expect(publicBackerName("")).toBe("Backer");
    expect(publicBackerName("  Maya  ")).toBe("Maya");
    expect(publicBackerFrom({ display_name: null, reward_tier: "Front Row", backed_at: "2026-12-29" })).toEqual({
      display_name: "Backer",
      avatar_url: null,
      reward_tier: "Front Row",
      backed_at: "2026-12-29",
    });
  });

  it("masks a display name that looks like an email", () => {
    expect(publicBackerName("maya@example.com")).toBe("Backer");
    expect(publicBackerName("  fan@rhozeland.app  ")).toBe("Backer");
    expect(publicBackerName("maya@localhost")).toBe("Backer");
    expect(publicBackerFrom({ display_name: "payer@example.com", reward_tier: "Front Row", backed_at: "2026-12-29" }).display_name).toBe("Backer");
  });
});
