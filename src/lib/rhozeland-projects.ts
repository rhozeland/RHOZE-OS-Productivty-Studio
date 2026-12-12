/**
 * Public view of the Dec 12 verified dataset.
 * internalOnly fields never leave this file. Server Incognito hides its
 * ticker, token image, and off-chain metadata links.
 */
import raw from "@/data/tokenized-projects.json";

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
    athMarketCapUsdApprox?: number;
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

function publicLine(value: string): string {
  return plain(value).replace(/\$SOLSTALGIA/gi, "the mint").replace(/\$RHOZE/gi, "the loyalty coin");
}

function clean(lines: string[] | undefined): string[] {
  return (lines ?? []).map((line) => publicLine(line)).filter((line) => line && !HIDDEN.test(line));
}

const COZAL_GALLERY: ShowcaseStill[] = [
  { src: "/projects/cozal/lisa.jpg", caption: "Lisa" },
  { src: "/projects/cozal/angels-in-the-snow.jpg", caption: "Angels in the Snow" },
  { src: "/projects/cozal/holy-water.jpg", caption: "Holy Water" },
  { src: "/projects/cozal/greatest-gift.jpg", caption: "My Greatest Gift of Life" },
  { src: "/projects/cozal/studio.jpg", caption: "Studio / JW Marriott" },
];

const SOLSTALGIA_GALLERY: ShowcaseStill[] = [
  { src: "/solstalgia/stills/greet-bot-entrance.webp", caption: "Mall entrance, in game" },
  { src: "/solstalgia/stills/dark-concourse.webp", caption: "Concourse, in game" },
  { src: "/solstalgia/stills/gallery-lounge.webp", caption: "Gallery lounge, in game" },
  { src: "/solstalgia/stills/rooftop-skyline.webp", caption: "Rooftop, in game" },
  { src: "/solstalgia/stills/ngmi-food-court.webp", caption: "Food court, in game" },
  { src: "/solstalgia/stills/gallery-statue.webp", caption: "Gallery, in game" },
  { src: "/solstalgia/stills/blackout-flashlight.webp", caption: "Blackout, in game" },
  { src: "/solstalgia/stills/corkboard-clues.webp", caption: "Clue board, in game" },
];

const SERVER_GALLERY: ShowcaseStill[] = [
  { src: "/projects/server-incognito/cover.jpg", caption: "Installation still" },
  { src: "/projects/server-incognito/loop.gif", caption: "Installation loop" },
];

const OOAK_GALLERY: ShowcaseStill[] = [
  { src: "/projects/ooak/cover.jpg", caption: "Studio frame" },
];

type ProjectVisual = {
  image: string | null;
  imageNote: string | null;
  gallery: ShowcaseStill[];
  place: string;
  oneLiner?: string;
};

const EMPTY_VISUAL: ProjectVisual = { image: null, imageNote: null, gallery: [], place: "Toronto" };

const VISUALS: Record<string, ProjectVisual> = {
  "solstalgia-mall": {
    image: SOLSTALGIA_GALLERY[0].src,
    imageNote: "In-game still from the live build.",
    gallery: SOLSTALGIA_GALLERY,
    place: "Produced in Toronto",
  },
  "server-incognito": {
    image: SERVER_GALLERY[0].src,
    imageNote: "Still from the Server Incognito installation.",
    gallery: SERVER_GALLERY,
    place: "Vector Festival, Toronto",
  },
  cozal: {
    image: "/projects/cozal/holy-water.jpg",
    imageNote: "Holy Water, from the Rhozeland catalog.",
    gallery: COZAL_GALLERY,
    place: "Toronto",
    oneLiner: "Corrado Salonia, Toronto. Holy Water, Sefra, and a catalog made with Rhozeland.",
  },
  ooak: {
    image: OOAK_GALLERY[0].src,
    imageNote: "A studio frame for the pitch. The releases are Saint Flair West, The Mask, and At The Shop.",
    gallery: OOAK_GALLERY,
    place: "Toronto",
    oneLiner: "Saint Flair West, The Mask, and At The Shop. Produced with Rhozeland in Toronto.",
  },
};

function visualsFor(id: string): ProjectVisual {
  return VISUALS[id] ?? EMPTY_VISUAL;
}

function moneyField(market: RawProject["market"]): number | null {
  if (!market) return null;
  return market.marketCapUsdOnchainSupply ?? market.marketCapUsd ?? market.fdvUsd ?? null;
}

function fallbackOneLiner(project: RawProject): string {
  const story = project.story?.oneLiner;
  if (story) return publicLine(story);
  const titles = (project.releases ?? []).map((release) => release.title);
  if (titles.length === 0) return project.name;
  return publicLine(`${project.name}: ${titles.join(", ")}.`);
}

function toShowcase(project: RawProject): ShowcaseProject {
  const tokenized = !!project.hasOnchainToken && !!project.token?.mint;
  const hideIdentity = project.id === "server-incognito";
  const links = project.links ?? {};
  const solscan = links.solscan ?? (project.token?.mint ? `https://solscan.io/token/${project.token.mint}` : null);
  const gecko = links.geckoterminal ?? null;
  const visuals = visualsFor(project.id);
  const oneLiner = visuals.oneLiner ?? fallbackOneLiner(project);
  const releases = (project.releases ?? []).map((release) => ({
    title: release.title,
    detail: publicLine([release.type, release.copy].filter(Boolean).join(", ")),
    href: release.page || release.youtube,
    image: release.title === "Holy Water" ? "/projects/cozal/holy-water.jpg" : undefined,
  }));
  return {
    id: project.id,
    name: project.name,
    badge: tokenized ? "On-chain" : "Pitch ready",
    oneLiner,
    place: visuals.place,
    hasToken: tokenized,
    symbol: tokenized && !hideIdentity ? (project.displayName ?? null) : null,
    mint: tokenized ? project.token!.mint! : null,
    solscan: tokenized ? solscan : null,
    gecko: tokenized ? gecko : null,
    pool: tokenized ? project.market?.pool ?? null : null,
    priceUsd: tokenized ? project.market?.priceUsd ?? null : null,
    marketCapUsd: tokenized ? moneyField(project.market) : null,
    peakMarketCapUsd: tokenized ? project.market?.athMarketCapUsdApprox ?? null : null,
    holders: tokenized ? project.token?.holders ?? null : null,
    curvePct: tokenized ? project.token?.graduationPct ?? null : null,
    graduated: tokenized ? project.token?.graduated !== false && (project.token?.graduationPct ?? 0) >= 100 : false,
    lastTrade: tokenized ? project.market?.lastCandleDate ?? null : null,
    volume24hUsd: tokenized ? project.market?.volume24hUsd ?? null : null,
    image: visuals.image,
    imageNote: visuals.imageNote,
    gallery: visuals.gallery,
    releases,
    facts: clean(project.story?.facts).slice(0, 4),
  };
}

function withCatalog(project: ShowcaseProject): ShowcaseProject {
  if (project.id !== "cozal") return project;
  const extras: ShowcaseRelease[] = [
    { title: "Lisa", detail: "Catalog visual from the Rhozeland studio archive.", image: "/projects/cozal/lisa.jpg" },
    { title: "Angels in the Snow", detail: "Catalog visual from the Rhozeland studio archive.", image: "/projects/cozal/angels-in-the-snow.jpg" },
    { title: "My Greatest Gift of Life", detail: "Catalog visual from the Rhozeland studio archive.", image: "/projects/cozal/greatest-gift.jpg" },
    { title: "Studio / JW Marriott", detail: "Studio and JW Marriott work with Cozal in Toronto.", image: "/projects/cozal/studio.jpg" },
  ];
  const order = ["Lisa", "Angels in the Snow", "Holy Water", "Sefra", "My Greatest Gift of Life", "Studio / JW Marriott"];
  const byTitle = new Map([...project.releases, ...extras].map((release) => [release.title, release]));
  const releases = [
    ...order.map((title) => byTitle.get(title)).filter((release): release is ShowcaseRelease => !!release),
    ...[...project.releases, ...extras].filter((release) => !order.includes(release.title)),
  ];
  return { ...project, releases };
}

const ALL_PROJECTS: ShowcaseProject[] = projects.map((project) => withCatalog(toShowcase(project)));

/** The studio loyalty coin. Part 1. Never a pitch card. */
export const LOYALTY_COIN: ShowcaseProject | undefined = ALL_PROJECTS.find((project) => project.id === "rhoze");

export const SHOWCASE_PROJECTS: ShowcaseProject[] = ALL_PROJECTS.filter((project) => project.id !== "rhoze");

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
  { id: "rhozeland", name: "Rhozeland", category: "Businesses", blurb: "The Toronto studio. Part 1, the portfolio, lives at rhozeland.com.", href: "https://www.rhozeland.com" },
  { id: "solstalgia-mall", name: "Solstalgia Mall", category: "Brands", blurb: "A playable 90s mall in the browser, produced by Rhozeland.", href: "/project/solstalgia-mall" },
  { id: "server-incognito", name: "Server Incognito", category: "Brands", blurb: "A Rhozeland installation at Vector Festival 2025, Toronto.", href: "/project/server-incognito" },
  { id: "cozal", name: "Cozal", category: "Artists", blurb: "Corrado Salonia. Holy Water and Sefra, with Rhozeland.", href: "/project/cozal" },
  { id: "ooak", name: "Ooak", category: "Artists", blurb: "Saint Flair West, The Mask, and At The Shop.", href: "/project/ooak" },
  { id: "michael-le", name: "Michael Lé", category: "Investors", blurb: "Rhozeland founder. Server Incognito is his installation.", href: "/project/server-incognito" },
] as const;

export const DIRECTORY_CATEGORIES = ["All", "Brands", "Artists", "Businesses", "Investors"] as const;
