import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@/lib/product-name";
import { DEMO_PACKAGES, DEMO_REWARDS, HERO_CLIPS, DEMO_MEDIA } from "@/components/home/home-media";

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

  it("builds the hero from live and on-set clips, not a Cozal headshot", () => {
    expect(HERO_CLIPS.length).toBeGreaterThan(3);
    expect(HERO_CLIPS.some((clip) => clip.src.includes("b-cdn.net"))).toBe(true);
    expect(HERO_CLIPS.map((clip) => clip.poster).join(" ")).not.toContain("cozal-portrait-blue-backdrop");
    const hero = readFileSync("src/components/home/HomeHero.tsx", "utf8");
    expect(hero).toContain("Explore Rhoze");
    expect(hero).toContain("/pitch?view=grid");
    expect(hero).not.toContain("cozal-portrait-blue-backdrop");
    expect(DEMO_MEDIA.cyan).toBe("/rz/cozal-portrait-cyan-seated.jpg");
  });

  it("uses the Rhoze mark on the homepage, not the multicolour cube", () => {
    const nav = readFileSync("src/components/rz/RzNav.tsx", "utf8");
    expect(nav).toContain("/rz/rhoze-mark.png");
    expect(nav).not.toContain("rhozeland-logo");
  });
});
