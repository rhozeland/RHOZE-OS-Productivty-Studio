/**
 * Public view of the Dec 12 verified dataset.
 * internalOnly fields never leave this file. Server Incognito hides its
 * ticker, token image, and off-chain metadata links.
 */
import raw from "@/data/tokenized-projects.json";
import { presentProject } from "@/lib/showcase-art";

const HIDDEN = /pump\.fun|\bpump\b|indol[eé]stic|\$indo|\bindo\b|steelo|annabelle|\bemc\b|young\s*\$?\s*teelo|toronto academy/i;

export type ShowcaseRelease = { title: string; detail: string; href?: string; image?: string };

export type ShowcaseStill = { src: string; caption: string };

export type ShowcaseProject = {
  id: string;
  name: string;
  badge: string;
  oneLiner: string;
  place: string;
  hasToken: boolean;
  /** Null when the ticker must not be shown. */
  symbol: string | null;
  mint: string | null;
  solscan: string | null;
  gecko: string | null;
  pool: string | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  peakMarketCapUsd: number | null;
  holders: number | null;
  curvePct: number | null;
  graduated: boolean;
  lastTrade: string | null;
  volume24hUsd: number | null;
  image: string | null;
  imageNote: string | null;
  gallery: ShowcaseStill[];
  releases: ShowcaseRelease[];
  facts: string[];
};

type RawProject = {
  id: string;
  name: string;
  displayName?: string;
  hasOnchainToken?: boolean;
  token?: {
    mint?: string;
    symbol?: string;
    holders?: number;
    graduationPct?: number;
    graduated?: boolean;
    image?: string;
  } | null;
  market?: {
    priceUsd?: number;
    marketCapUsd?: number;
    marketCapUsdOnchainSupply?: number;
    fdvUsd?: number;
    athMarketCapUsdApprox?: number | null;
    volume24hUsd?: number;
    lastCandleDate?: string;
    pool?: string;
    venue?: string;
  } | null;
  links?: Record<string, string>;
  story?: { oneLiner?: string; facts?: string[] };
  releases?: { title: string; type?: string; copy?: string; page?: string; youtube?: string }[];
};

const projects = (raw as { projects: RawProject[] }).projects;

/** Visible copy uses commas and periods, never an em dash. */
function plain(value: string): string {
  return value.replace(/\s*—\s*/g, ", ").replace(/\s+/g, " ").trim();
}

function clean(lines: string[] | undefined): string[] {
  return (lines ?? [])
    .map((line) => plain(line).replace(/\$SOLSTALGIA/gi, "the mint").replace(/\$RHOZE/gi, "the loyalty coin"))
    // Self-reported token peaks stay off the public page.
    .map((line) => line.replace(/peaked near \$[\d.,]+\s*k market cap that day\.?\s*/i, ""))
    .filter((line) => line && !HIDDEN.test(line) && !/\$148\s*k/i.test(line));
}

function moneyField(market: RawProject["market"]): number | null {
  if (!market) return null;
  return market.marketCapUsdOnchainSupply ?? market.marketCapUsd ?? market.fdvUsd ?? null;
}

function toShowcase(project: RawProject): ShowcaseProject {
  const tokenized = !!project.hasOnchainToken && !!project.token?.mint;
  const hideIdentity = project.id === "server-incognito";
  const links = project.links ?? {};
  const solscan = links.solscan ?? (project.token?.mint ? `https://solscan.io/token/${project.token.mint}` : null);
  const gecko = links.geckoterminal ?? null;
  const mapped = (project.releases ?? []).map((release) => ({
    title: release.title,
    detail: plain([release.type, release.copy].filter(Boolean).join(", ")),
    href: release.page || release.youtube,
  }));
  const art = presentProject({
    id: project.id,
    name: project.name,
    story: plain(project.story?.oneLiner ?? ""),
    releases: mapped,
  });
  return {
    id: project.id,
    name: project.name,
    badge: tokenized ? "On-chain" : "Pitch ready",
    oneLiner: art.oneLiner,
    place: art.place,
    hasToken: tokenized,
    symbol: tokenized && !hideIdentity ? (project.displayName ?? null) : null,
    mint: tokenized ? project.token!.mint! : null,
    solscan: tokenized ? solscan : null,
    gecko: tokenized ? gecko : null,
    pool: tokenized ? project.market?.pool ?? null : null,
    priceUsd: tokenized ? project.market?.priceUsd ?? null : null,
    marketCapUsd: tokenized ? moneyField(project.market) : null,
    // Server Incognito's old peak was a self-reported token figure. Do not show it.
    peakMarketCapUsd: tokenized && project.id !== "server-incognito" ? project.market?.athMarketCapUsdApprox ?? null : null,
    holders: tokenized ? project.token?.holders ?? null : null,
    curvePct: tokenized ? project.token?.graduationPct ?? null : null,
    graduated: tokenized ? project.token?.graduated !== false && (project.token?.graduationPct ?? 0) >= 100 : false,
    lastTrade: tokenized ? project.market?.lastCandleDate ?? null : null,
    volume24hUsd: tokenized ? project.market?.volume24hUsd ?? null : null,
    image: art.image,
    imageNote: art.imageNote,
    gallery: art.gallery,
    releases: art.releases,
    facts: clean(project.story?.facts).slice(0, 4),
  };
}

const ALL_PROJECTS: ShowcaseProject[] = projects.map(toShowcase);

/** The creative house loyalty coin. Part 1. Never a pitch card. */
export const LOYALTY_COIN: ShowcaseProject | undefined = ALL_PROJECTS.find((project) => project.id === "rhoze");

// Rhoze is the loyalty coin. Ooak is not a RhozeOS project, so it never gets a page.
export const SHOWCASE_PROJECTS: ShowcaseProject[] = ALL_PROJECTS.filter((project) => project.id !== "rhoze" && project.id !== "ooak");

export function showcaseProject(id: string | undefined): ShowcaseProject | undefined {
  return SHOWCASE_PROJECTS.find((project) => project.id === id);
}

export function usd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "-";
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });
}

/** Directory rows built only from the verified projects and their artists. */
export const DIRECTORY_ENTRIES = [
  { id: "rhozeland", name: "Rhozeland", category: "Businesses", blurb: "The Toronto creative house. Part 1, the portfolio, lives at rhozeland.com.", href: "https://www.rhozeland.com" },
  { id: "solstalgia-mall", name: "Solstalgia Mall", category: "Brands", blurb: "A playable 90s mall in the browser, produced by Rhozeland.", href: "/project/solstalgia-mall" },
  { id: "server-incognito", name: "Server Incognito", category: "Brands", blurb: "A Rhozeland installation at Vector Festival 2025, Toronto.", href: "/project/server-incognito" },
  { id: "cozal", name: "Cozal", category: "Artists", blurb: "Corrado Salonia. Holy Water and Sefra, with Rhozeland.", href: "/project/cozal" },
  { id: "michael-le", name: "Michael Lé", category: "Investors", blurb: "Rhozeland founder. Server Incognito is his installation.", href: "/project/server-incognito" },
] as const;

export const DIRECTORY_CATEGORIES = ["All", "Brands", "Artists", "Businesses", "Investors"] as const;
