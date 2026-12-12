import { describe, expect, it } from "vitest";
import {
  RHOZELAND_CAMPAIGNS,
  followPillLabel,
  isBlockedPublicCopy,
} from "./public-showcase";

describe("public showcase", () => {
  it("lists the four real Rhozeland campaigns", () => {
    expect(RHOZELAND_CAMPAIGNS.map((campaign) => campaign.title)).toEqual([
      "Rhozeland $RHOZE",
      "Solstalgia Mall $SOLSTALGIA",
      "Server Incognito",
      "Cozal",
      "Ooak",
    ]);
    expect(RHOZELAND_CAMPAIGNS.find((campaign) => campaign.id === "server-incognito")?.title.includes("INDO")).toBe(false);
  });

  it("hides demo, client-shoot, and banned names", () => {
    for (const name of [
      "Summer Daydream!",
      "Night Market EP",
      "Palapa",
      "Saunoa",
      "Indoléstic",
      "Toronto Academy",
      "EMC showcase",
      "YOUNG $TEELO",
      "Annabelle",
      "Pump.fun launch",
    ]) {
      expect(isBlockedPublicCopy(name)).toBe(true);
    }
    expect(isBlockedPublicCopy("Rhozeland $RHOZE")).toBe(false);
    expect(isBlockedPublicCopy("Server Incognito")).toBe(false);
    expect(isBlockedPublicCopy("Cozal")).toBe(false);
    expect(isBlockedPublicCopy("Ooak")).toBe(false);
    expect(isBlockedPublicCopy("Solstalgia Mall")).toBe(false);
  });

  it("names the follow pill", () => {
    expect(followPillLabel(false, false)).toBe("Follow");
    expect(followPillLabel(false, true)).toBe("Follow back");
    expect(followPillLabel(true, true)).toBe("Following");
  });
});
