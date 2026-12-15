import { describe, expect, it } from "vitest";
import {
  RHOZELAND_CAMPAIGNS,
  followPillLabel,
  isBlockedPublicCopy,
  publicHouseLine,
  publicPersonName,
} from "./public-showcase";

describe("public showcase", () => {
  it("lists the creative house projects without tickers or the loyalty coin", () => {
    expect(RHOZELAND_CAMPAIGNS.map((campaign) => campaign.title)).toEqual([
      "Solstalgia Mall",
      "Server Incognito",
      "Cozal",
    ]);
    for (const campaign of RHOZELAND_CAMPAIGNS) {
      expect(campaign.title.includes("$")).toBe(false);
      expect(campaign.image).toBeTruthy();
    }
    expect(RHOZELAND_CAMPAIGNS.find((campaign) => campaign.id === "server-incognito")?.title.includes("INDO")).toBe(false);
    expect(RHOZELAND_CAMPAIGNS.some((campaign) => campaign.id === "rhoze")).toBe(false);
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
    expect(publicHouseLine("The Toronto creative house. Part 1, the portfolio, lives at rhozeland.com.")).toBe("Toronto content house.");
    expect(publicHouseLine("RhozeOS is Part 2, the project OS.")).toBe("");
    expect(publicPersonName("Indoléstic", "Cozal")).toBe("Cozal");
    expect(publicPersonName("Cozal", "Rhozeland")).toBe("Cozal");
    expect(isBlockedPublicCopy("Ooak")).toBe(true);
    expect(isBlockedPublicCopy("Solstalgia Mall")).toBe(false);
  });

  it("names the follow pill", () => {
    expect(followPillLabel(false, false)).toBe("Follow");
    expect(followPillLabel(false, true)).toBe("Follow back");
    expect(followPillLabel(true, true)).toBe("Following");
  });
});
