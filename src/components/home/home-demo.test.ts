import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@/lib/product-name";
import { ARTIST_RAIL, COZAL_GALLERY, DEMO_PACKAGES, DEMO_REWARDS, HERO_CLIPS, DEMO_MEDIA } from "@/components/home/home-media";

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
    expect(demo).toContain("Step {demo.step + 1} of 3");
    // How it works names the existing scan-to-back path in one line.
    expect(demo).toContain("Scan the event poster QR, open the project, and tap Back.");
  });

  it("builds the hero from live and on-set clips, not a Cozal headshot", () => {
    expect(HERO_CLIPS.length).toBeGreaterThan(3);
    expect(HERO_CLIPS.some((clip) => clip.caption.includes("Cozal"))).toBe(true);
    expect(HERO_CLIPS.some((clip) => clip.caption.includes("JSAL"))).toBe(true);
    expect(HERO_CLIPS.some((clip) => clip.caption.includes("Ess B"))).toBe(true);
    expect(HERO_CLIPS.some((clip) => clip.caption.includes("Carina"))).toBe(true);
    expect(HERO_CLIPS.map((clip) => clip.poster).join(" ")).not.toContain("cozal-portrait-blue-backdrop");
    const hero = readFileSync("src/components/home/HomeHero.tsx", "utf8");
    expect(hero).toContain("Explore Rhoze");
    expect(hero).toContain("/pitch?view=grid");
    expect(hero).not.toContain("cozal-portrait-blue-backdrop");
    expect(DEMO_MEDIA.cyan).toBe("/rz/cozal-holy-water-cozal.jpg");
    // Homepage reel opens on Cozal, then Carina, Ess B, Fingaz, and JSAL last.
    expect(HERO_CLIPS.map((clip) => clip.caption)).toEqual([
      "Holy Water · Cozal",
      "Lucky Charm · Carina",
      "Ess B",
      "Fingaz",
      "Rising Phoenix · JSAL",
    ]);
    expect(HERO_CLIPS[0].src).toBe("/rz/hero-cozal-holy-water.mp4");
    expect(HERO_CLIPS[4].cropDesk).toBe("52% 40%");
    expect(HERO_CLIPS.map((clip) => clip.src).join(" ")).not.toContain("sefra-scene");
    expect(HERO_CLIPS.map((clip) => clip.src).join(" ")).not.toContain("hero-phoenix");
    expect(HERO_CLIPS.map((clip) => clip.src).join(" ")).not.toContain("hero-community");
  });

  it("uses the Rhoze mark on the homepage, not the multicolour cube", () => {
    const nav = readFileSync("src/components/rz/RzNav.tsx", "utf8");
    expect(nav).toContain("/rz/rhozeland-mark-mono.png");
    expect(nav).not.toContain("rhozeland-logo");
  });

  it("keeps the Cozal gallery unique and the artist rail in house order", () => {
    const gallery = COZAL_GALLERY.map((item) => item.src);
    expect(new Set(gallery).size).toBe(gallery.length);
    expect(gallery).not.toContain("/rz/cozal-holy-water-hood-close.jpg");
    expect(ARTIST_RAIL.map((item) => item.cap).slice(0, 5)).toEqual(["Cozal", "Carina", "Ess B", "Fingaz", "JSAL"]);
  });
});
