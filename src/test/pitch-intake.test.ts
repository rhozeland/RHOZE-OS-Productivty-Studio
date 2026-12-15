import { beforeEach, describe, expect, it } from "vitest";
import {
  agreementText,
  encodePitchTags,
  noteSavedPledge,
  progressPercent,
  readPitchOffer,
  resetPledgeMemory,
  rewardLabel,
  shownRaised,
} from "@/lib/pitch-intake";

describe("pitch intake", () => {
  beforeEach(() => {
    resetPledgeMemory();
  });

  it("round-trips category, deadline, rewards, and file names", () => {
    const tags = encodePitchTags({
      category: "music",
      deadline: "2026-06-01",
      rewards: ["perks", "early_access", "credit"],
      revenueSharePct: null,
      tokenizeLater: true,
      fileNames: ["demo.mp3"],
    });
    const offer = readPitchOffer(tags, "A studio credit and a short note.");
    expect(offer.category).toBe("music");
    expect(offer.categoryLabel).toBe("Music");
    expect(offer.deadline).toBe("2026-06-01");
    expect(offer.tokenizeLater).toBe(true);
    expect(offer.files).toEqual(["demo.mp3"]);
    expect(offer.rewards.map(rewardLabel)).toEqual(["Perks", "Early access", "Credits"]);
    expect(offer.note).toBe("A studio credit and a short note.");
  });

  it("builds a pledge agreement without an em dash", () => {
    const offer = readPitchOffer(
      encodePitchTags({
        category: "film",
        deadline: "2026-08-01",
        rewards: ["perks"],
        revenueSharePct: null,
        tokenizeLater: false,
        fileNames: [],
      }),
      "A poster.",
    );
    const text = agreementText("Night Market", 250, offer);
    expect(text).toContain("Night Market");
    expect(text).toContain("Perks");
    expect(text).toContain("A poster.");
    expect(text).toContain("Your card is charged when you back.");
    expect(text).toContain("If the goal isn't met, you're fully refunded.");
    expect(text).not.toMatch(/—|–/);
    expect(text).not.toMatch(/Jason|Pump\.fun|Indoléstic|Steelo|\bEMC\b/);
  });

  it("caps progress at the goal", () => {
    expect(progressPercent(0, 1000)).toBe(0);
    expect(progressPercent(250, 1000)).toBe(25);
    expect(progressPercent(5000, 1000)).toBe(100);
    expect(progressPercent(10, 0)).toBe(0);
  });

  it("shows a saved pledge once and does not keep a failed pledge in the browser", () => {
    expect(shownRaised("pitch-1", 0)).toBe(0);
    noteSavedPledge("pitch-1", 40);
    expect(shownRaised("pitch-1", 0)).toBe(40);
    expect(shownRaised("pitch-1", 40)).toBe(40);
    localStorage.setItem("rhoze-demo-pledges", JSON.stringify([{ projectId: "pitch-2", amountCad: 15 }]));
    expect(shownRaised("pitch-2", 0)).toBe(0);
  });
});
