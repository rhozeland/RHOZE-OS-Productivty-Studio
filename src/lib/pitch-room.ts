/** Pitch Room rules: the "Open to" options and how tags map onto them. */

export const MAX_PITCH_MESSAGE = 500;

export const OPEN_TO = [
  { key: "funding", label: "Funding", words: ["fund", "grant", "invest", "financ"] },
  { key: "sponsorship", label: "Sponsorship", words: ["sponsor"] },
  { key: "brand", label: "Brand partnership", words: ["brand", "partner"] },
  { key: "production", label: "Production support", words: ["production", "producer"] },
  { key: "collaborators", label: "Collaborators", words: ["collab"] },
  { key: "equipment", label: "Equipment", words: ["equipment", "gear"] },
  { key: "distribution", label: "Distribution", words: ["distribut"] },
] as const;

export type OpenToKey = (typeof OPEN_TO)[number]["key"];

/**
 * Which "Open to" options a project or open call matches, from its
 * categories or tags. A project with a CAD goal is always open to funding.
 */
export function openToFor(tags: (string | null | undefined)[] | null | undefined, opts: { hasGoal?: boolean } = {}): OpenToKey[] {
  const text = (tags ?? []).filter(Boolean).map((tag) => String(tag).toLowerCase());
  return OPEN_TO.filter(
    (option) =>
      (option.key === "funding" && !!opts.hasGoal) ||
      text.some((tag) => option.words.some((word) => tag.includes(word))),
  ).map((option) => option.key);
}

/** A deadline from a "deadline:" tag, the description, or the listing's day count. */
export function deadlineLabel(
  description: string | null | undefined,
  tags: (string | null | undefined)[] | null | undefined,
  days: number | null | undefined,
): string | null {
  for (const tag of tags ?? []) {
    const hit = /^\s*(?:deadline|due)\s*[:=-]\s*(.+)$/i.exec(tag ?? "");
    if (hit?.[1]?.trim()) return hit[1].trim();
  }
  const inText = /\b(?:deadline|due(?: by)?)\s*[:-]?\s*([^\n.;]{3,40})/i.exec(description ?? "");
  if (inText?.[1]?.trim()) return inText[1].trim();
  if (typeof days === "number" && days > 0) return `${days} ${days === 1 ? "day" : "days"}`;
  return null;
}
