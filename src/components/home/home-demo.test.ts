import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@/lib/product-name";
import { DEMO_PACKAGES, DEMO_REWARDS, HERO_MEDIA, DEMO_MEDIA } from "@/components/home/home-media";

describe("homepage demo", () => {
  it("uses the Rhoze name and the real Cozal rewards and packages", () => {
    expect(PRODUCT_NAME).toBe("Rhoze");
    expect(DEMO_REWARDS.map((item) => item.name)).toEqual(["Front Row", "Backstage", "Producer Circle"]);
    expect(DEMO_PACKAGES.map((item) => item.name)).toEqual(["Presenting partner", "Session partner", "Content partner"]);
  });

  it("keeps the demo off the payment writers and fills every step", () => {
    const demo = readFileSync("src/components/home/HomeDemo.tsx", "utf8");
    expect(demo).not.toContain("saveWaitlist");
    expect(demo).not.toContain("PledgeSheet");
    expect(demo).toContain("Pick a reward");
    expect(demo).toContain("Follow the work");
    expect(demo).toContain("Brand packages");
    expect(demo).toContain("app-title");
    expect(demo).toContain("Step {step + 1} of 3");
  });

  it("keeps the hero and demo on different Cozal stills", () => {
    expect(HERO_MEDIA.main).not.toBe(DEMO_MEDIA.cyan);
    expect(HERO_MEDIA.main).toBe("/rz/cozal-portrait-blue-backdrop.jpg");
    expect(DEMO_MEDIA.cyan).toBe("/rz/cozal-portrait-cyan-seated.jpg");
  });

  it("uses the Rhoze mark on the homepage, not the multicolour cube", () => {
    const nav = readFileSync("src/components/rz/RzNav.tsx", "utf8");
    expect(nav).toContain("/rz/rhoze-mark.png");
    expect(nav).not.toContain("rhozeland-logo");
  });
});
