/**
 * How a project makes money. Status only, unless the owner writes a figure into the line.
 */
export type IncomeStatus = "Live" | "Testing" | "Planned";

export type IncomeStream = {
  label: string;
  detail: string;
  status: IncomeStatus;
};

export const INCOME_STATUSES: IncomeStatus[] = ["Live", "Testing", "Planned"];

const SEEDS: Record<string, IncomeStream[]> = {
  "solstalgia-mall": [
    { label: "Merch", detail: "The Solstalgia collection sells on rhozeland.shop.", status: "Live" },
    { label: "Events", detail: "Gamer cafe nights.", status: "Testing" },
    { label: "In-game storefronts", detail: "Artists and brands rent space in the mall.", status: "Planned" },
    { label: "Sponsorships and brand drops", detail: "A brand moment inside the mall.", status: "Planned" },
  ],
  "cozal-live-run": [
    { label: "Tickets", detail: "Shows and the live run.", status: "Planned" },
    { label: "Merch", detail: "A small run tied to the music.", status: "Planned" },
    { label: "Brand partners", detail: "A partner on a show or a film.", status: "Planned" },
  ],
  "fus-freestyles-season-2": [
    { label: "Sponsorship", detail: "A brand beside the season.", status: "Planned" },
    { label: "YouTube revenue", detail: "Live when the channel is monetized.", status: "Planned" },
  ],
  "server-incognito": [
    { label: "Art sales and editions", detail: "Works and editions from the piece.", status: "Planned" },
    { label: "Installations and commissions", detail: "LIFT and Vector Festival 2025 installation.", status: "Live" },
  ],
  "rhozeland-house": [
    { label: "Client services", detail: "Content house revenue. No figures on the public page.", status: "Live" },
    { label: "Products and merch", detail: "Sold on rhozeland.shop.", status: "Live" },
  ],
};

export const INCOME_TYPES: { id: string; label: string; streams: IncomeStream[] }[] = [
  { id: "music", label: "Music and live", streams: [
    { label: "Tickets", detail: "Shows and the live run.", status: "Planned" },
    { label: "Merch", detail: "A small run tied to the music.", status: "Planned" },
    { label: "Sync and licensing", detail: "Music placed in a film or a show.", status: "Planned" },
    { label: "Brand partners", detail: "A partner on a show or a release.", status: "Planned" },
  ] },
  { id: "series", label: "Series", streams: [
    { label: "Sponsorship", detail: "A brand beside the series.", status: "Planned" },
    { label: "Licensing", detail: "The series licensed to a platform.", status: "Planned" },
    { label: "Ad revenue", detail: "Ads on the episodes.", status: "Planned" },
  ] },
  { id: "game", label: "Game", streams: [
    { label: "In-game storefronts", detail: "Artists and brands rent space.", status: "Planned" },
    { label: "Events", detail: "Play nights and pop-ups.", status: "Planned" },
    { label: "Merch", detail: "A collection tied to the game.", status: "Planned" },
    { label: "Sponsorships", detail: "A brand drop inside the game.", status: "Planned" },
  ] },
  { id: "art", label: "Art", streams: [
    { label: "Sales and editions", detail: "Works and editions.", status: "Planned" },
    { label: "Installations and commissions", detail: "A commission or a window.", status: "Planned" },
    { label: "Partnerships", detail: "A partner on a show.", status: "Planned" },
  ] },
  { id: "company", label: "Company", streams: [
    { label: "Client services", detail: "Work sold to clients. No figures until you write them.", status: "Planned" },
    { label: "Products", detail: "A product the company sells.", status: "Planned" },
  ] },
];

export function seedIncome(slug: string): IncomeStream[] {
  return (SEEDS[slug] ?? []).map((row) => ({ ...row }));
}

export function readIncome(config: unknown, slug: string): IncomeStream[] {
  const saved = config && typeof config === "object" ? (config as { income?: unknown }).income : null;
  if (!Array.isArray(saved)) return seedIncome(slug);
  const rows = saved.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const label = (item as { label?: unknown }).label;
    const detail = (item as { detail?: unknown }).detail;
    const status = (item as { status?: unknown }).status;
    if (typeof label !== "string" || !label.trim()) return [];
    const chip: IncomeStatus = status === "Live" || status === "Testing" || status === "Planned" ? status : "Planned";
    return [{ label, detail: typeof detail === "string" ? detail : "", status: chip }];
  });
  if (rows.length === 0) return seedIncome(slug);
  return rows;
}
