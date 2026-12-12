/**
 * Proof of work Rhozeland has actually shipped inside RhozeOS.
 * Four verified Rhozeland campaigns. Tester rows and client shoots stay out.
 */
import logo from "@/assets/rhozeland-logo.png";
import alley from "@/assets/images/rhozeland-neon-noir-alley.png";
import sticker from "@/assets/images/rhozeland-community-dp-sticker.png";
import film from "@/assets/images/rhozeland-community-banner-filmstrip.png";

export interface RhozeInitiative {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  /** One true line about what Rhozeland already did. No invented totals. */
  proof: string;
  image: string;
  accent: string;
  href: string;
}

export const RHOZE_INITIATIVES: RhozeInitiative[] = [
  {
    id: "rhoze",
    title: "Rhozeland $RHOZE",
    kicker: "Flagship live campaign",
    summary: "The community coin. Livestream campaign, live price, and DevNet backing.",
    proof: "Live community campaign with a livestream and an on-chain coin.",
    image: logo,
    accent: "#F24CAE",
    href: "/campaigns/rhoze",
  },
  {
    id: "server-incognito",
    title: "Server Incognito",
    kicker: "Tokenized project",
    summary: "A Rhozeland project that was tokenized and carried on-chain.",
    proof: "Rhozeland tokenized this project.",
    image: alley,
    accent: "#231F20",
    href: "/campaigns/server-incognito",
  },
  {
    id: "cozal",
    title: "Cozal",
    kicker: "Artist mint",
    summary: "Rhozeland minted a collectible release with Cozal.",
    proof: "On-chain collectible minted for the artist.",
    image: sticker,
    accent: "#F78D11",
    href: "/campaigns/cozal",
  },
  {
    id: "ooak",
    title: "Ooak",
    kicker: "Artist mint",
    summary: "Rhozeland minted on-chain proof with Ooak.",
    proof: "On-chain mint for the artist collaboration.",
    image: film,
    accent: "#70CDA9",
    href: "/campaigns/ooak",
  },
];

export function findInitiative(id: string | undefined): RhozeInitiative | undefined {
  return RHOZE_INITIATIVES.find((item) => item.id === id);
}

const BLOCKED_TITLES = [
  "night market",
  "summer daydream",
  "palapa",
  "saunoa",
  "ebay live",
  "cafe drambuie",
  "café drambuie",
  "next stop japan",
  "haunted harbour",
  "haunted harbor",
  "indoléstic",
  "indolestic",
  "toronto academy",
  "solstalgia",
  "steelo",
  "annabelle",
];

/** True when a title is a client commercial, a banned name, or a retired demo pitch. */
export function isBlockedRhozeTitle(title: string | null | undefined): boolean {
  const normalized = (title ?? "").toLowerCase();
  if (!normalized) return false;
  if (BLOCKED_TITLES.some((needle) => normalized.includes(needle))) return true;
  if (/\bemc\b/.test(normalized) && normalized.includes("academy")) return true;
  return false;
}

/** Relabel the old brand line so Rhozeland is a creative hub, not a physical studio. */
export function publicRhozeName(name: string | null | undefined): string {
  const value = (name ?? "").trim();
  if (/rhozeland/i.test(value) && /studio/i.test(value)) return "Rhozeland creative hub";
  return value;
}

/** Hide a market-source label that would print a third-party launch brand. */
export function publicMarketSource(source: string | null | undefined): string | null {
  if (!source) return null;
  if (/pump/i.test(source)) return "Solana";
  return source;
}
