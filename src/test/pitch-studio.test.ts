import { describe, expect, it } from "vitest";
import {
  PRODUCTION_ORIGIN,
  canOpenStudio,
  canVisitStudio,
  formatHolders,
  formatMarketValue,
  pitchBackUrl,
  pitchQrUrl,
  pitchShareUrl,
  publicTokenTicker,
  wantsPledgeFromSearch,
  leadWithCozal,
} from "@/lib/pitch-studio";
import { parsePublicToken } from "@/lib/token-public";

describe("project page rules", () => {
  it("shares the live site from a local preview", () => {
    expect(pitchShareUrl("solstalgia-mall", { hostname: "localhost", origin: "http://localhost:5173" })).toBe(
      `${PRODUCTION_ORIGIN}/pitch/solstalgia-mall`,
    );
    expect(pitchShareUrl("cozal-live-run", { hostname: "127.0.0.1", origin: "http://127.0.0.1:5173" })).toBe(
      `${PRODUCTION_ORIGIN}/pitch/cozal-live-run`,
    );
  });

  it("keeps the current site when it is not a local preview", () => {
    expect(pitchShareUrl("fus", { hostname: "rhozeland.app", origin: "https://rhozeland.app" })).toBe(
      "https://rhozeland.app/pitch/fus",
    );
    expect(pitchShareUrl("fus", { hostname: "rhozeland.lovable.app", origin: "https://rhozeland.lovable.app" })).toBe(
      "https://rhozeland.lovable.app/pitch/fus",
    );
  });

  it("turns the share QR into a scan-to-back link", () => {
    expect(pitchBackUrl("cozal-live-run", { hostname: "rhozeland.app", origin: "https://rhozeland.app" })).toBe(
      "https://rhozeland.app/pitch/cozal-live-run?back=1",
    );
    expect(pitchQrUrl("https://rhozeland.app/pitch/cozal-live-run")).toBe(
      "https://rhozeland.app/pitch/cozal-live-run?back=1",
    );
    expect(wantsPledgeFromSearch(new URLSearchParams("back=1"))).toBe(true);
    expect(wantsPledgeFromSearch(new URLSearchParams("pledge=1"))).toBe(true);
    expect(wantsPledgeFromSearch(new URLSearchParams(""))).toBe(false);
  });

  it("puts Cozal Live Run first", () => {
    expect(leadWithCozal([
      { slug: "solstalgia-mall", title: "Solstalgia Mall" },
      { slug: "cozal-live-run", title: "Cozal: Live Run" },
      { slug: "fus-freestyles-season-2", title: "FUS Freestyles: Season 2" },
    ]).map((pitch) => pitch.slug)).toEqual([
      "cozal-live-run",
      "solstalgia-mall",
      "fus-freestyles-season-2",
    ]);
  });

  it("opens Manage for owner, manager, editor, and the creator", () => {
    expect(canOpenStudio("owner")).toBe(true);
    expect(canOpenStudio("Manager")).toBe(true);
    expect(canOpenStudio("editor")).toBe(true);
    expect(canOpenStudio("viewer")).toBe(false);
    expect(canOpenStudio(null)).toBe(false);
    expect(canOpenStudio("viewer", true)).toBe(true);
  });

  it("keeps Manage closed for signed-out visitors and non-members", () => {
    expect(canVisitStudio({ signedIn: false, role: null, isCreator: false, isAdmin: false })).toBe(false);
    expect(canVisitStudio({ signedIn: true, role: null, isCreator: false, isAdmin: false })).toBe(false);
    expect(canVisitStudio({ signedIn: true, role: "editor", isCreator: false, isAdmin: false })).toBe(true);
    expect(canVisitStudio({ signedIn: true, role: null, isCreator: false, isAdmin: true })).toBe(true);
  });

  it("prints house tickers and hides a blocked symbol", () => {
    expect(publicTokenTicker("solstalgia-mall", "INDO")).toBe("SOLSTALGIA");
    expect(publicTokenTicker("rhozeland-house")).toBe("RHOZE");
    expect(publicTokenTicker("server-incognito", "INDO")).toBeNull();
    expect(publicTokenTicker("a-new-pitch", "WAVE")).toBe("WAVE");
  });

  it("reads holders and a published market figure, and stays blank when they are missing", () => {
    const read = parsePublicToken(
      { data: { attributes: { symbol: "SOLSTALGIA", holders: { count: 7 } } } },
      { data: [{ attributes: { market_cap_usd: null, fdv_usd: "2298.22" } }] },
    );
    expect(read).toEqual({ holders: 7, marketUsd: 2298.22, symbol: "SOLSTALGIA" });
    expect(parsePublicToken({}, {})).toEqual({ holders: null, marketUsd: null, symbol: null });
  });

  it("does not invent a market figure", () => {
    expect(formatMarketValue(null)).toBe("Not available");
    expect(formatMarketValue(0)).toBe("Not available");
    expect(formatHolders(undefined)).toBe("Not available");
    expect(formatMarketValue(1397.4)).toBe("$1,397");
    expect(formatHolders(15)).toBe("15");
  });
});
