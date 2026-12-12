/**
 * RhozeOS Launch Helper rules: the launch package built from a project's own
 * fields, the ticker and mint checks, and the honest pricing states.
 */
import { isValidSolanaAddress } from "@/lib/solana";
import { pumpFunCreateUrl } from "@/lib/pump-fun";

export const TICKER_MIN = 3;
export const TICKER_MAX = 6;
export const DESCRIPTION_MAX = 280;
export const LAUNCH_RAILS_NOTE =
  "Launched on Solana via standard bonding-curve rails — no manual mint setup required.";

/** The helper shows one card at a time: pick, review, launch, link. */
export const LAUNCH_STEPS = 4;

/** The card named by ?step=, kept inside 1–4. Anything else opens the first card. */
export function launchStep(raw?: string | null): number {
  const value = Math.trunc(Number(raw));
  return Number.isFinite(value) ? Math.min(LAUNCH_STEPS, Math.max(1, value)) : 1;
}

const lettersOnly = (value: string) => value.toUpperCase().replace(/[^A-Z]/g, "");

/** 3–6 uppercase letters from a project title. A "$TICKER" in the title wins. */
export function deriveLaunchTicker(title?: string | null): string {
  const text = (title ?? "").trim();
  const tagged = text.match(/\$([A-Za-z]{3,6})(?![A-Za-z])/);
  if (tagged) return tagged[1].toUpperCase();

  const words = text.split(/[^A-Za-z]+/).filter(Boolean);
  const acronym = lettersOnly(words.map((word) => word[0]).join(""));
  if (acronym.length >= TICKER_MIN) return acronym.slice(0, TICKER_MAX);

  const compact = lettersOnly(text);
  if (compact.length >= TICKER_MIN) return compact.slice(0, TICKER_MAX);
  return (compact + "COIN").slice(0, Math.max(TICKER_MIN, Math.min(TICKER_MAX, compact.length + 4)));
}

/** Keeps typing tidy: uppercase letters only, never longer than the cap. */
export const cleanTickerInput = (value: string) => lettersOnly(value).slice(0, TICKER_MAX);

/** A short sentence when the ticker is not usable, otherwise null. */
export function tickerError(value: string): string | null {
  if (!value) return "Add a ticker.";
  if (!/^[A-Z]+$/.test(value)) return "Use letters A–Z only.";
  if (value.length < TICKER_MIN) return `Use at least ${TICKER_MIN} letters.`;
  if (value.length > TICKER_MAX) return `Use ${TICKER_MAX} letters or fewer.`;
  return null;
}

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** A Solana mint is a base58 public key: 32 bytes, 32–44 characters. */
export function isValidMint(value: string): boolean {
  const mint = value.trim();
  return BASE58_RE.test(mint) && isValidSolanaAddress(mint);
}

export function clampDescription(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, DESCRIPTION_MAX);
}

export interface LaunchProject {
  id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  pitch_media_url: string | null;
  public_slug: string | null;
}

/** Only a real web address can be copied or downloaded as artwork. */
export function launchCover(project: Pick<LaunchProject, "cover_image_url" | "pitch_media_url">): string | null {
  const url = project.cover_image_url || project.pitch_media_url || "";
  return /^https:\/\//i.test(url) ? url : null;
}

export function projectLinks(project: Pick<LaunchProject, "id" | "public_slug">): { label: string; url: string }[] {
  const origin = window.location.origin;
  const links = [{ label: "Rhozeland project page", url: `${origin}/pitch/${project.id}` }];
  if (project.public_slug) links.push({ label: "Release page", url: `${origin}/release/${project.public_slug}` });
  return links;
}

/** The external launch page, pre-filled where it accepts it. */
export function launchUrl(input: { name: string; ticker: string; description: string; cover: string | null }): string {
  return pumpFunCreateUrl({ name: input.name, symbol: input.ticker, description: input.description, imageUrl: input.cover });
}

export type LaunchState = "guest" | "not-launched" | "pricing-pending" | "linked";

/**
 * tokenUsd is undefined when no price was looked up (guests cannot), null
 * when the lookup found no listing yet. A missing price is never filled in.
 */
export function launchState(input: { signedIn: boolean; mint: string | null; tokenUsd: number | null | undefined }): LaunchState {
  if (!input.mint) return input.signedIn ? "not-launched" : "guest";
  if (input.tokenUsd === undefined) return "linked";
  const priced = typeof input.tokenUsd === "number" && Number.isFinite(input.tokenUsd) && input.tokenUsd > 0;
  return priced ? "linked" : "pricing-pending";
}

/** What the desk writes when an owner links a mint. */
export function linkedTokenPatch(input: { mint: string; ticker: string; name: string }) {
  return {
    backer_tokenized: true,
    linked_token_mint: input.mint.trim(),
    linked_token_ticker: input.ticker,
    linked_token_name: input.name.trim().slice(0, 80),
  };
}
