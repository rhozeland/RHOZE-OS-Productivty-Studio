import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, isPrimaryNavActive } from "./primary-nav";

describe("primary nav", () => {
  it("lists Home, Discover, Directory, Workspace, Feed in that order", () => {
    expect(PRIMARY_NAV.map((item) => item.label)).toEqual([
      "Home",
      "Discover",
      "Directory",
      "Workspace",
      "Feed",
    ]);
  });

  it("points each item at its screen", () => {
    expect(PRIMARY_NAV.map((item) => item.path)).toEqual([
      "/home",
      "/pitch",
      "/directory",
      "/workspace",
      "/feed",
    ]);
  });

  it("lights one item at a time", () => {
    const cases: [string, string, string][] = [
      ["/home", "", "home"],
      ["/pitch", "", "discover"],
      ["/pitch/solstalgia-mall", "", "discover"],
      ["/pitch/new", "", "discover"],
      ["/directory", "", "directory"],
      ["/backer", "", "directory"],
      ["/workspace", "", "workspace"],
      [`/workspace/abc/edit`, "", "workspace"],
      ["/projects/abc", "", "workspace"],
      ["/feed", "", "feed"],
    ];
    for (const [pathname, search, id] of cases) {
      const active = PRIMARY_NAV.filter((item) => isPrimaryNavActive(item.id, pathname, search));
      expect(active.map((item) => item.id), `${pathname}${search}`).toEqual([id]);
    }
  });

  it("does not treat a backer desk or the messages inbox as those tabs", () => {
    expect(isPrimaryNavActive("directory", "/backer/solstalgia-mall", "")).toBe(false);
    expect(isPrimaryNavActive("workspace", "/messages", "")).toBe(false);
    expect(isPrimaryNavActive("workspace", "/messages", "?tab=projects")).toBe(false);
    expect(isPrimaryNavActive("workspace", "/messages", "?tab=inquiries")).toBe(false);
    expect(isPrimaryNavActive("discover", "/pitchfork", "")).toBe(false);
  });
});
