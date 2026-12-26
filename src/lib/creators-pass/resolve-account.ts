import { resolveAccountType, type PublicProfileLike } from "@/lib/profile/account";
import { PASS_TRACK_IDS, type PassTrackId } from "./types";

export type PassAccountFields = PublicProfileLike;

/**
 * The pass track is the profile account type from `resolveAccountType`.
 * `legacy` (no account type yet) returns null so the page can preview a
 * track without calling it theirs. `fan` in the URL is the supporter track.
 */
export function resolvePassTrack(profile: PassAccountFields | null | undefined): PassTrackId | null {
  const account = resolveAccountType(profile);
  if (account === "legacy") return null;
  // Investor pass data stays stored. The public pass treats that account as a supporter.
  if (account === "investor") return "supporter";
  return account;
}

export function parsePassTrack(value: string | null | undefined): PassTrackId | null {
  if (!value) return null;
  const id = value.trim().toLowerCase();
  if (id === "fan") return "supporter";
  // Investor track data stays in the catalog. The public URL no longer opens it.
  if (id === "investor") return null;
  return (PASS_TRACK_IDS as readonly string[]).includes(id) ? (id as PassTrackId) : null;
}
