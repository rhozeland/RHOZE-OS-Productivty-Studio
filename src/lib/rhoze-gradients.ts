/**
 * Rhozeland gradient palette — single source of truth.
 *
 * Brand Guide 2025 hues only: pink #F24CAE · sky #7CD5F0 · orange #F78D11 ·
 * mint #70CDA9. The product accent is the iridescent gradient in index.css.
 *
 * One colourway is picked per UTC day → the platform gets a fresh
 * personality every morning while still reading as Rhozeland.
 */

export type RhozeGradient = {
  /** Stable id (used for keys / debugging) */
  id: string;
  /** Display name */
  name: string;
  /** Vivid 3-stop linear gradient — for headlines, active pills, accents */
  text: string;
  /** Pastel multi-radial — for canvas backgrounds (behind globe, hero) */
  surface: string;
  /** Soft glow halo — sits behind floating UI (dock, FAB) */
  halo: string;
  /** Tailwind-style stop trio for arbitrary 3-stop linears */
  stops: [string, string, string];
};

/** Helper — build a 3-stop linear given hsl triples. */
const linear = (a: string, b: string, c: string, angle = 135) =>
  `linear-gradient(${angle}deg, hsl(${a}), hsl(${b}), hsl(${c}))`;

/** Helper — soft pastel surface (low-saturation radial wash). */
const surface = (a: string, b: string, c: string) =>
  [
    `radial-gradient(ellipse 60% 50% at 20% 25%, hsl(${a} / 0.45) 0%, transparent 60%)`,
    `radial-gradient(ellipse 55% 50% at 80% 30%, hsl(${b} / 0.40) 0%, transparent 60%)`,
    `radial-gradient(ellipse 60% 55% at 50% 85%, hsl(${c} / 0.35) 0%, transparent 65%)`,
    `linear-gradient(180deg, hsl(0 0% 100% / 0.04), hsl(0 0% 100% / 0))`,
  ].join(",");

const halo = (a: string, b: string, c: string) =>
  `linear-gradient(90deg, hsl(${a} / 0.45), hsl(${b} / 0.45), hsl(${c} / 0.45))`;

export const RHOZE_GRADIENTS: RhozeGradient[] = [
  {
    id: "bloom",
    name: "Bloom",
    stops: ["325 86% 62%", "325 86% 62%", "157 48% 62%"],
    text: linear("325 86% 62%", "325 86% 62%", "157 48% 62%"),
    surface: surface("325 86% 86%", "194 79% 86%", "170 50% 80%"),
    halo: halo("325 86% 62%", "325 86% 62%", "157 48% 62%"),
  },
  {
    id: "sunrise",
    name: "Sunrise",
    stops: ["32 94% 58%", "325 86% 62%", "194 79% 71%"],
    text: linear("32 94% 58%", "325 86% 62%", "194 79% 71%"),
    surface: surface("20 80% 82%", "330 70% 85%", "194 79% 86%"),
    halo: halo("32 94% 58%", "325 86% 62%", "194 79% 71%"),
  },
  {
    id: "mint-fizz",
    name: "Mint Fizz",
    stops: ["157 48% 62%", "194 79% 71%", "194 79% 71%"],
    text: linear("157 48% 62%", "194 79% 71%", "194 79% 71%"),
    surface: surface("170 60% 80%", "200 70% 82%", "194 79% 86%"),
    halo: halo("157 48% 62%", "194 79% 71%", "194 79% 71%"),
  },
  {
    id: "pastel-drift",
    name: "Pastel Drift",
    stops: ["194 79% 71%", "325 86% 70%", "32 94% 62%"],
    text: linear("194 79% 71%", "325 86% 70%", "32 94% 62%"),
    surface: surface("194 79% 86%", "325 86% 86%", "20 80% 85%"),
    halo: halo("194 79% 71%", "325 86% 70%", "32 94% 62%"),
  },
  {
    id: "aurora",
    name: "Aurora",
    stops: ["157 48% 62%", "325 86% 62%", "32 94% 52%"],
    text: linear("157 48% 62%", "325 86% 62%", "32 94% 52%"),
    surface: surface("170 50% 80%", "325 80% 84%", "38 80% 82%"),
    halo: halo("157 48% 62%", "325 86% 62%", "32 94% 52%"),
  },
];

/**
 * Pick today's gradient deterministically based on UTC day-of-year so it
 * rotates exactly once per day across all clients. Manual override via
 * VITE_RHOZE_GRADIENT (id) for testing.
 */
export const todayGradient = (): RhozeGradient => {
  const override = (import.meta as any).env?.VITE_RHOZE_GRADIENT as string | undefined;
  if (override) {
    const hit = RHOZE_GRADIENTS.find((g) => g.id === override);
    if (hit) return hit;
  }
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const diff = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - start;
  const doy = Math.floor(diff / 86_400_000);
  return RHOZE_GRADIENTS[doy % RHOZE_GRADIENTS.length];
};

/** Stable lookup by id (e.g. for storybook / settings overrides). */
export const gradientById = (id: string) =>
  RHOZE_GRADIENTS.find((g) => g.id === id) ?? RHOZE_GRADIENTS[0];
