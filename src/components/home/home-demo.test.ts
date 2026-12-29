import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@/lib/product-name";
import { DEMO_PACKAGES, DEMO_PORTRAIT, DEMO_REWARDS, HERO_MEDIA, HOME_ARTISTS } from "@/components/home/home-media";

describe("homepage demo", () => {
  it("uses the Rhoze name and the real Cozal rewards and packages", () => {
    expect(PRODUCT_NAME).toBe("Rhoze");
    expect(DEMO_REWARDS.map((item) => item.name)).toEqual(["Front Row", "Backstage", "Producer Circle"]);
    expect(DEMO_PACKAGES.map((item) => item.name)).toEqual(["Presenting partner", "Session partner", "Content partner"]);
  });

  it("keeps the demo off the payment and waitlist writers", () => {
    const demo = readFileSync("src/components/home/HomeDemo.tsx", "utf8");
    expect(demo).not.toContain("saveWaitlist");
    expect(demo).not.toContain("supabase");
    expect(demo).not.toContain("PledgeSheet");
    expect(demo).toContain("Demo only");
    expect(demo).toContain("formatCadShort");
    expect(demo).toContain("WaitlistForm");
    expect(demo).toContain("Step {step + 1} of 3");
  });

  it("keeps the hero, demo, and artists card on different Cozal stills", () => {
    expect(HERO_MEDIA.main).not.toBe(DEMO_PORTRAIT);
    expect(HOME_ARTISTS[0].src).not.toBe(DEMO_PORTRAIT);
    expect(HOME_ARTISTS[0].src).not.toBe(HERO_MEDIA.main);
    expect(DEMO_PORTRAIT).toBe("/home/cozal-blue-stand.jpg");
    expect(HOME_ARTISTS.map((artist) => artist.name)).toEqual(["Cozal", "FUS Freestyles"]);
    expect(HOME_ARTISTS[0].src).toBe("/home/cozal-blue-seated.jpg");
    expect(HERO_MEDIA.main).toBe("/home/cozal-cyan-seated.jpg");
  });
});
