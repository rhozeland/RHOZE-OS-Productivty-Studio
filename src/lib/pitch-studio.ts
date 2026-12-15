/**
 * Private project page rules: who may open Manage, the public share link,
 * and which ticker is safe to show. A new coin is not created here.
 * The in-repo coin tools only read a coin or save a mint you already have.
 */

export const PRODUCTION_ORIGIN = "https://rhozeland.app";

/** House tickers we are allowed to print. Server Incognito's on-chain ticker stays hidden. */
const HOUSE_TICKER: Record<string, string> = {
  "rhozeland-house": "RHOZE",
  "solstalgia-mall": "SOLSTALGIA",
};

const BLOCKED_TICKER = /^(INDO|INDOLESTIC)$/i;
const STUDIO_ROLES = new Set(["owner", "manager", "editor"]);

/** Local previews must share the live site, not http://localhost or 127.0.0.1. */
export function pitchShareUrl(slugOrId: string, location: { hostname: string; origin: string }): string {
  const host = location.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  const origin = (local ? PRODUCTION_ORIGIN : location.origin).replace(/\/$/, "");
  return `${origin}/pitch/${slugOrId}`;
}

/** Owner, manager, and editor may open Manage. A viewer may not. The pitch creator may. */
export function canOpenStudio(role: string | null | undefined, isCreator = false): boolean {
  if (isCreator) return true;
  return STUDIO_ROLES.has((role ?? "").trim().toLowerCase());
}

/** A ticker for the token card. Blank when the symbol is missing or must not be shown. */
export function publicTokenTicker(slug: string, remoteSymbol?: string | null): string | null {
  const house = HOUSE_TICKER[slug];
  if (house) return house;
  const symbol = (remoteSymbol ?? "").replace(/^\$/, "").trim();
  if (!symbol || BLOCKED_TICKER.test(symbol) || !/^[A-Za-z0-9]{2,12}$/.test(symbol)) return null;
  return symbol.toUpperCase();
}

export function formatMarketValue(usd: number | null | undefined): string {
  if (usd == null || !Number.isFinite(usd)) return "Not available";
  return `$${Math.round(usd).toLocaleString("en-CA")}`;
}

export function formatHolders(count: number | null | undefined): string {
  if (count == null || !Number.isFinite(count)) return "Not available";
  return Math.round(count).toLocaleString("en-CA");
}
