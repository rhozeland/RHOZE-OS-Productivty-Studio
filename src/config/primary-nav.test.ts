import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, isPrimaryNavActive } from "./primary-nav";

describe("primary nav", () => {
  it("lists Home, Projects, Backed, Account in that order", () => {
    expect(PRIMARY_NAV.map((item) => item.label)).toEqual([
      "Home",
      "Projects",
      "Backed",
      "Account",
    ]);
  });

  it("points each item at its screen", () => {
    expect(PRIMARY_NAV.map((item) => item.path)).toEqual([
      "/home",
      "/pitch?view=grid",
      "/pitch/pledges",
      "/settings",
    ]);
  });

  it("lights one item at a time", () => {
    const cases: [string, string, string][] = [
      ["/home", "", "home"],
      ["/pitch", "", "projects"],
      ["/pitch/cozal-live-run", "", "projects"],
      ["/pitch/new", "", "projects"],
      ["/project/cozal", "", "projects"],
      ["/pitch/pledges", "", "backed"],
      ["/pitch/pledges/abc", "", "backed"],
      ["/settings", "", "account"],
      ["/profile", "", "account"],
    ];
    for (const [pathname, search, id] of cases) {
      const active = PRIMARY_NAV.filter((item) => isPrimaryNavActive(item.id, pathname, search));
      expect(active.map((item) => item.id), `${pathname}${search}`).toEqual([id]);
    }
  });

  it("does not treat the messages inbox as a primary tab", () => {
    expect(isPrimaryNavActive("projects", "/messages", "")).toBe(false);
    expect(isPrimaryNavActive("projects", "/pitchfork", "")).toBe(false);
  });
});
