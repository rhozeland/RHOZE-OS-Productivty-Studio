import { describe, expect, it, vi } from "vitest";
import {
  LAUNCH_RAILS_NOTE, cleanTickerInput, clampDescription, deriveLaunchTicker, isValidMint, launchState, launchStep, projectLinks, tickerError,
} from "@/lib/launch-helper";

describe("Launch Helper ticker", () => {
  it("derives 3–6 uppercase letters from a project title", () => {
    expect(deriveLaunchTicker("Neon Dreams: An Indie EDM Journey")).toBe("NDAIEJ");
    expect(deriveLaunchTicker("Summer Daydream!")).toBe("SUMMER");
    expect(deriveLaunchTicker("Rhozeland $RHOZE")).toBe("RHOZE");
    for (const title of ["", "A", "Go 42", "é", "One Two Three Four Five Six Seven Eight"]) {
      expect(deriveLaunchTicker(title)).toMatch(/^[A-Z]{3,6}$/);
    }
  });

  it("accepts only 3–6 letters A–Z", () => {
    expect(tickerError("RHOZE")).toBeNull();
    expect(tickerError("ABC")).toBeNull();
    expect(tickerError("AB")).not.toBeNull();
    expect(tickerError("ABCDEFG")).not.toBeNull();
    expect(tickerError("AB1")).not.toBeNull();
    expect(tickerError("")).not.toBeNull();
    expect(cleanTickerInput("rho-ze 99 land")).toBe("RHOZEL");
  });
});

describe("Launch Helper mint and states", () => {
  it.each([
    "https://id-preview--1eb96272-3a81-41d3-a24e-de61831ea64c.lovable.app",
    "https://rhozeland.lovable.app",
  ])("keeps project and release links on the current origin %s", (origin) => {
    vi.stubGlobal("window", { location: { origin } });
    try {
      expect(projectLinks({ id: "project-123", public_slug: "release-123" })).toEqual([
        { label: "Rhozeland project page", url: `${origin}/pitch/project-123` },
        { label: "Release page", url: `${origin}/release/release-123` },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("accepts a real Solana mint and rejects anything else", () => {
    expect(isValidMint("7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump")).toBe(true);
    expect(isValidMint("  7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump ")).toBe(true);
    expect(isValidMint("")).toBe(false);
    expect(isValidMint("0x52908400098527886E0F7030069857D2E4169EE7")).toBe(false);
    expect(isValidMint("7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpumO")).toBe(false);
    expect(isValidMint("abc")).toBe(false);
  });

  it("never reports a price that was not returned", () => {
    expect(launchState({ signedIn: false, mint: null, tokenUsd: undefined })).toBe("guest");
    expect(launchState({ signedIn: true, mint: null, tokenUsd: undefined })).toBe("not-launched");
    expect(launchState({ signedIn: true, mint: "m", tokenUsd: null })).toBe("pricing-pending");
    expect(launchState({ signedIn: true, mint: "m", tokenUsd: 0 })).toBe("pricing-pending");
    expect(launchState({ signedIn: true, mint: "m", tokenUsd: 0.0021 })).toBe("linked");
  });

  it("caps the description and keeps the launch note free of third-party brands", () => {
    expect(clampDescription("a".repeat(500))).toHaveLength(280);
    expect(LAUNCH_RAILS_NOTE).toBe("Launched on Solana via standard bonding-curve rails — no manual mint setup required.");
  });

  it("opens one of four cards from ?step=, defaulting to the first", () => {
    expect(launchStep(null)).toBe(1);
    expect(launchStep("abc")).toBe(1);
    expect(launchStep("0")).toBe(1);
    expect(launchStep("3")).toBe(3);
    expect(launchStep("4")).toBe(4);
    expect(launchStep("9")).toBe(4);
  });
});
