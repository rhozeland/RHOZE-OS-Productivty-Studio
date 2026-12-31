import { describe, expect, it } from "vitest";
import { COIN_LAUNCH_ENABLED } from "@/lib/feature-flags";
import { AGREEMENT_V3 } from "@/lib/legal-copy";
import { pitchTakesPayment } from "@/lib/pitch-seller";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("seller flag and Solana copy", () => {
  it("lets only the Cozal pilot take payment before the seller column exists", () => {
    expect(pitchTakesPayment({ slug: "cozal-live-run" })).toBe(true);
    expect(pitchTakesPayment({ slug: "fus-freestyles-season-2" })).toBe(false);
    expect(pitchTakesPayment({ slug: "fus-freestyles-season-2", rhozeland_seller: true })).toBe(true);
    expect(pitchTakesPayment({ slug: "cozal-live-run", rhozeland_seller: false })).toBe(false);
    expect(pitchTakesPayment({ slug: "rhozeland-a789e5af", rhozeland_seller: true, goal_cad: 0 })).toBe(false);
  });

  it("keeps live coin launch off", () => {
    expect(COIN_LAUNCH_ENABLED).toBe(false);
  });

  it("keeps the Solana page free of ownership and price language", () => {
    const page = readFileSync(resolve("src/pages/WhyLaunchCoinPage.tsx"), "utf8");
    expect(page).toMatch(/USDC/);
    expect(page).toMatch(/Backer Pass/);
    expect(page).not.toMatch(/ownership|upside|sparkline|passive|7.?15%/i);
    expect(page).not.toMatch(/—|–/);
  });

  it("records the new agreement without an em dash", () => {
    expect(AGREEMENT_V3).toContain("HST");
    expect(AGREEMENT_V3).toContain("Ontario");
    expect(AGREEMENT_V3).not.toMatch(/—|–/);
  });
});
