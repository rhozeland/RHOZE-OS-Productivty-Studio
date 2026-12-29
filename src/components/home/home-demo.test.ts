import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@/lib/product-name";
import { DEMO_PACKAGES, DEMO_REWARDS } from "@/components/home/home-media";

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
    expect(demo).not.toContain("$10,000");
  });
});
