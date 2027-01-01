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

/** Scan-to-back link. The pitch page opens the Back sheet when `back=1` is present. */
export function pitchBackUrl(slugOrId: string, location: { hostname: string; origin: string }): string {
  return `${pitchShareUrl(slugOrId, location)}?back=1`;
}

/** QR payload from an already-built share URL. Empty stays empty. */
export function pitchQrUrl(shareUrl: string): string {
  if (!shareUrl) return "";
  return `${shareUrl}?back=1`;
}

/** True when a shared pitch URL asked to open the Back / Pledge sheet. */
export function wantsPledgeFromSearch(search: { get: (name: string) => string | null }): boolean {
  return search.get("back") === "1" || search.get("pledge") === "1";
}

/** True when this row is the Cozal Live Run house pitch. */
export function isCozalPitch(pitch: { slug?: string | null; title?: string | null }): boolean {
  return /cozal/i.test(pitch.slug ?? "") || /cozal/i.test(pitch.title ?? "");
}

/** Puts Cozal first and leaves the rest of the list in place. */
export function leadWithCozal<T extends { slug?: string | null; title?: string | null }>(pitches: T[]): T[] {
  return [...pitches].sort((a, b) => Number(isCozalPitch(b)) - Number(isCozalPitch(a)));
}

/** Owner, manager, and editor may open Manage. A viewer may not. The pitch creator may. */
export function canOpenStudio(role: string | null | undefined, isCreator = false): boolean {
  if (isCreator) return true;
  return STUDIO_ROLES.has((role ?? "").trim().toLowerCase());
}

/** Manage stays closed unless the person is the owner, a collaborator, or an admin. */
export function canVisitStudio(input: { signedIn: boolean; role: string | null | undefined; isCreator: boolean; isAdmin: boolean }): boolean {
  if (!input.signedIn) return false;
  if (input.isAdmin) return true;
  return canOpenStudio(input.role, input.isCreator);
}

/** A ticker for the token card. Blank when the symbol is missing or must not be shown. */
export function publicTokenTicker(slug: string, remoteSymbol?: string | null): string | null {
  const house = HOUSE_TICKER[slug];
  if (house) return house;
  const symbol = (remoteSymbol ?? "").replace(/^\$/, "").trim();
  if (!symbol || BLOCKED_TICKER.test(symbol) || !/^[A-Za-z0-9]{2,12}$/.test(symbol)) return null;
  return symbol.toUpperCase();
}

/** A published market figure. Zero and missing both count as empty. */
function publishedMarketUsd(usd: number | null | undefined): number | null {
  if (usd == null) return null;
  if (!Number.isFinite(usd)) return null;
  if (usd <= 0) return null;
  return usd;
}

export function formatMarketValue(usd: number | null | undefined): string {
  const amount = publishedMarketUsd(usd);
  if (amount == null) return "Not available";
  return `$${Math.round(amount).toLocaleString("en-CA")}`;
}

export function formatHolders(count: number | null | undefined): string {
  if (count == null || !Number.isFinite(count)) return "Not available";
  return Math.round(count).toLocaleString("en-CA");
}
