import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPES,
  PUBLIC_ACCOUNT_TYPES,
  PRIVATE_PROFILE_KEYS,
  PUBLIC_PROFILE_COLUMNS,
  SECTIONS_BY_ACCOUNT,
  asServices,
  isSectionVisible,
  messagesOpen,
  resolveAccountType,
  sanitizePublicPayload,
  visibleSections,
} from "./account";

describe("unified profile account types", () => {
  it("keeps four account types on one section map", () => {
    expect(ACCOUNT_TYPES).toEqual(["creator", "supporter", "brand", "investor"]);
    expect(PUBLIC_ACCOUNT_TYPES).toEqual(["creator", "supporter", "brand"]);
    expect(SECTIONS_BY_ACCOUNT.creator).toEqual([
      "overview", "portfolio", "projects", "looking_for", "services", "achievements",
    ]);
    expect(SECTIONS_BY_ACCOUNT.supporter).toEqual([
      "overview", "following", "supported", "saved", "activity", "achievements",
    ]);
    expect(SECTIONS_BY_ACCOUNT.brand).toEqual([
      "overview", "opportunities", "collaborations", "partnerships", "supported", "team", "achievements",
    ]);
    expect(SECTIONS_BY_ACCOUNT.investor).toEqual([
      "overview", "portfolio", "interests", "supported", "activity", "achievements",
    ]);
  });

  it("maps legacy fan and creator roles without a second profile", () => {
    expect(resolveAccountType({ account_type: "brand", user_type: "fan" })).toBe("brand");
    expect(resolveAccountType({ user_type: "creator" })).toBe("creator");
    expect(resolveAccountType({ user_type: "musician" })).toBe("creator");
    expect(resolveAccountType({ user_type: "fan" })).toBe("supporter");
    expect(resolveAccountType({ user_type: "brand" })).toBe("brand");
    expect(resolveAccountType({ user_type: "investor" })).toBe("investor");
    expect(resolveAccountType({ primary_role: "investor" })).toBe("investor");
    expect(resolveAccountType({})).toBe("legacy");
  });

  it("hides sensitive sections until the account opts in", () => {
    expect(isSectionVisible("supporter", "saved", {}, false)).toBe(false);
    expect(isSectionVisible("supporter", "activity", {}, false)).toBe(false);
    expect(isSectionVisible("supporter", "following", {}, false)).toBe(true);
    expect(isSectionVisible("investor", "portfolio", {}, false)).toBe(false);
    expect(isSectionVisible("investor", "portfolio", { portfolio: true }, false)).toBe(true);
    expect(isSectionVisible("brand", "team", {}, false)).toBe(false);
    expect(isSectionVisible("creator", "services", {}, false)).toBe(true);
    expect(isSectionVisible("supporter", "saved", {}, true)).toBe(true);
    expect(visibleSections("investor", { portfolio: true }, false)).toEqual([
      "overview", "portfolio", "interests", "achievements",
    ]);
  });

  it("strips wallet, contract, and amount fields from public copy", () => {
    const clean = sanitizePublicPayload({
      title: "Mix",
      rate_label: "From a conversation",
      wallet_address: "So11111111111111111111111111111111111111112",
      amount: 25000,
      terms: "2x preference",
      nested: { contract: "pdf", summary: "Public note" },
    });
    expect(clean).toEqual({
      title: "Mix",
      rate_label: "From a conversation",
      nested: { summary: "Public note" },
    });
    expect(asServices([
      { title: "Session", rate_label: "Half day", amount: 800, wallet_address: "secret" },
    ])).toEqual([
      { id: "Session", title: "Session", summary: undefined, rate_label: "Half day", available: undefined },
    ]);
  });

  it("keeps public and private column lists disjoint", () => {
    const overlap = PUBLIC_PROFILE_COLUMNS.filter((column) =>
      (PRIVATE_PROFILE_KEYS as readonly string[]).includes(column),
    );
    expect(overlap).toEqual([]);
  });

  it("closes messages when the profile limits them to followers", () => {
    expect(messagesOpen({ dm_subscribers_only: true }, false, false)).toBe(false);
    expect(messagesOpen({ dm_subscribers_only: true }, true, false)).toBe(true);
    expect(messagesOpen({ dm_subscribers_only: false }, false, false)).toBe(true);
  });
});

describe("public profile SQL", () => {
  const sql = readFileSync(
    resolve(process.cwd(), "supabase/migrations/20261218130200_unified_profile_system.sql"),
    "utf8",
  );

  it("does not select private columns from the public profile function", () => {
    const match = sql.match(/-- PUBLIC_PROFILE_SELECT_BEGIN([\s\S]*?)-- PUBLIC_PROFILE_SELECT_END/);
    expect(match).toBeTruthy();
    const block = match![1];
    for (const key of PRIVATE_PROFILE_KEYS) {
      expect(block).not.toContain(key);
    }
    for (const column of ["account_type", "section_visibility", "services", "investor_kind"]) {
      expect(block).toContain(`p.${column}`);
    }
  });

  it("stores disclosed projects without financial columns", () => {
    const table = sql.match(/CREATE TABLE public.profile_public_projects \(([\s\S]*?)\);/);
    expect(table).toBeTruthy();
    const body = table![1].toLowerCase();
    expect(body).not.toContain("amount");
    expect(body).not.toContain("terms");
    expect(body).not.toContain("wallet");
    expect(body).not.toContain("contract");
    expect(body).toContain("is_public");
  });
});
