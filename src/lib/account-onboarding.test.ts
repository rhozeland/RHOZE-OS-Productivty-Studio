import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import {
  ACCOUNT_TYPES,
  BRAND_DEFAULTS,
  INVESTOR_DEFAULTS,
  accountHome,
  needsRoleChoice,
  safeReturnPath,
  signedInAuthPath,
  brandSetupProblems,
  canSubmitVerification,
  canUseRestrictedInvesting,
  documentProblem,
  investingBlock,
  investorPreferenceProblems,
  investorProfileProblems,
  normalizeWebsite,
  onboardingRoute,
} from "@/lib/account-onboarding";

describe("account types", () => {
  it("offers Creator, Supporter / Fan, and Brand / Organization", () => {
    expect(ACCOUNT_TYPES.map((type) => type.title)).toEqual(["Creator", "Supporter / Fan", "Brand / Organization"]);
  });

  it("sends each account type to its own onboarding steps", () => {
    expect(onboardingRoute("creator")).toBe("/onboarding/musician");
    expect(onboardingRoute("musician")).toBe("/onboarding/musician");
    expect(onboardingRoute("fan")).toBe("/onboarding/fan");
    expect(onboardingRoute("brand")).toBe("/onboarding/brand");
    expect(onboardingRoute("investor")).toBe("/welcome");
  });

  it("asks only a new profile with no role to choose one", () => {
    expect(needsRoleChoice(null, "2027-01-01T12:00:00.000Z")).toBe(true);
    expect(needsRoleChoice(null, "2026-12-30T20:39:04.000Z")).toBe(false);
    expect(needsRoleChoice("fan", "2027-01-01T12:00:00.000Z")).toBe(false);
  });

  it("returns a person to the pitch they were backing", () => {
    expect(safeReturnPath("/pitch/cozal-live-run?back=1")).toBe("/pitch/cozal-live-run?back=1");
    expect(safeReturnPath("https://evil.example")).toBeNull();
  });

  it("sends a signed-in visitor back to the Back link, or Home if none was saved", () => {
    expect(signedInAuthPath("/pitch/cozal-live-run?back=1")).toBe("/pitch/cozal-live-run?back=1");
    expect(signedInAuthPath(null)).toBe("/home");
    expect(signedInAuthPath("https://evil.example")).toBe("/home");
  });

  it("lands each account type on its own dashboard", () => {
    expect(accountHome("brand")).toBe("/pitch/cozal-live-run?for=brands");
    expect(accountHome("investor")).toBe("/backer");
    expect(accountHome("creator")).toBe("/pitch/new");
    expect(accountHome("fan")).toBe("/pitch/cozal-live-run");
  });
});

describe("verification", () => {
  it("lets a person submit only when nothing is under review or approved", () => {
    expect(canSubmitVerification("not_submitted")).toBe(true);
    expect(canSubmitVerification("rejected")).toBe(true);
    expect(canSubmitVerification("pending")).toBe(false);
    expect(canSubmitVerification("approved")).toBe(false);
  });

  it("keeps restricted investing locked until approved", () => {
    expect(canUseRestrictedInvesting("approved")).toBe(true);
    expect(canUseRestrictedInvesting("pending")).toBe(false);
    expect(canUseRestrictedInvesting("not_submitted")).toBe(false);
    expect(canUseRestrictedInvesting("rejected")).toBe(false);
  });

  it("blocks commitments for investor accounts that are not approved, and no one else", () => {
    expect(investingBlock({ account_type: "investor", verification_status: "pending" })).not.toBe("");
    expect(investingBlock({ account_type: "investor", verification_status: "not_submitted" })).not.toBe("");
    expect(investingBlock({ account_type: "investor", verification_status: "approved" })).toBe("");
    expect(investingBlock({ account_type: "brand", verification_status: "not_submitted" })).toBe("");
    expect(investingBlock(null)).toBe("");
  });

  it("accepts only PDFs and images under 10 MB", () => {
    expect(documentProblem({ type: "application/pdf", size: 1000 })).toBe("");
    expect(documentProblem({ type: "application/zip", size: 1000 })).not.toBe("");
    expect(documentProblem({ type: "image/png", size: 11 * 1024 * 1024 })).not.toBe("");
  });
});

describe("brand setup", () => {
  const complete = {
    ...BRAND_DEFAULTS,
    name: "North Loop Records",
    description: "An independent label backing Toronto artists.",
    industry: "Music & audio",
    location: "Toronto",
    contactEmail: "hello@northloop.example",
  };

  it("passes with the required fields and no website", () => {
    expect(brandSetupProblems(complete)).toEqual({});
  });

  it("names every missing required field", () => {
    expect(Object.keys(brandSetupProblems(BRAND_DEFAULTS)).sort()).toEqual(["contactEmail", "description", "industry", "location", "name"]);
  });

  it("rejects a website that is not one", () => {
    expect(brandSetupProblems({ ...complete, website: "not a site" }).website).toBeTruthy();
    expect(normalizeWebsite("northloop.example")).toBe("https://northloop.example");
  });
});

describe("investor steps", () => {
  it("needs a type, name, location and an interest", () => {
    expect(Object.keys(investorProfileProblems(INVESTOR_DEFAULTS)).sort()).toEqual(["interests", "kind", "location", "name"]);
    expect(investorProfileProblems({ ...INVESTOR_DEFAULTS, kind: "individual", name: "Ada Okafor", location: "Toronto", interests: ["Music"] })).toEqual({});
  });

  it("needs a category and a stage for preferences", () => {
    expect(Object.keys(investorPreferenceProblems(INVESTOR_DEFAULTS)).sort()).toEqual(["categories", "stages"]);
    expect(investorPreferenceProblems({ ...INVESTOR_DEFAULTS, categories: ["Music"], stages: ["Idea"] })).toEqual({});
  });
});
