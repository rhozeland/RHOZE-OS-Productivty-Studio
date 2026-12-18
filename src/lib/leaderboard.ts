/**
 * Shared leaderboard math with rhozeland.com (`rhozeland/rhoze`).
 *
 * `allTimePeople` is the same merge `src/create/leaderboard-data.ts` uses:
 * account standings from `creator_standings()` plus published rows from
 * `community_leaderboard`, sorted by points, then name.
 *
 * rhozeland.app stores a separate reward-credit ledger. Those public totals
 * are merged in afterwards and never replace a person already on the
 * rhozeland.com board, so the .com ranking of shared names stays put.
 */

export type Standing = {
  slug: string;
  display_name: string;
  photo_url: string | null;
  xp: number;
  contributions: number;
  rank_position: number;
};

export type Historical = {
  id: string;
  username: string;
  points: number;
};

export type BoardPerson = {
  key: string;
  name: string;
  photo: string | null;
  href: string | null;
  points: number;
  historical: boolean;
};

export type AppStanding = {
  user_id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  points: number;
};

/** Point values rhozeland.com shows beside "Earn on projects". */
export const PROJECT_POINT_AMOUNTS = {
  release_published: 500,
  project_like: 25,
  role_application: 100,
} as const;

export const RHOZE_SITE_ORIGIN = "https://rhozeland.com";

export function allTimePeople(current: Standing[], historical: Historical[]): BoardPerson[] {
  return [
    ...current.map((r) => ({
      key: `account:${r.slug}`,
      name: r.display_name.replace(/^@/, ""),
      photo: r.photo_url,
      href: `/creator/${encodeURIComponent(r.slug)}`,
      points: Number(r.xp),
      historical: false,
    })),
    ...historical.map((r) => ({
      key: `history:${r.id}`,
      name: r.username.replace(/^@/, ""),
      photo: null,
      href: null,
      points: Number(r.points),
      historical: true,
    })),
  ].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export function normalizeLeaderboardName(name: string): string {
  return name.replace(/^@/, "").normalize("NFC").trim().toLowerCase();
}

/**
 * Insert public rhozeland.app reward totals into the rhozeland.com board.
 * A person already listed (same display name or username) keeps their
 * rhozeland.com points and is not added a second time.
 */
export function mergeAppStandings(people: BoardPerson[], app: AppStanding[]): BoardPerson[] {
  const names = new Set(people.map((person) => normalizeLeaderboardName(person.name)));
  const seenUsers = new Set<string>();
  const extra: BoardPerson[] = [];

  for (const row of app) {
    if (!row.user_id || seenUsers.has(row.user_id)) continue;
    const points = Number(row.points);
    if (!Number.isFinite(points) || points <= 0) continue;

    const name = (row.display_name || row.username || "Creator").replace(/^@/, "").trim() || "Creator";
    const aliases = [normalizeLeaderboardName(name)];
    if (row.username) aliases.push(normalizeLeaderboardName(row.username));
    if (aliases.some((alias) => names.has(alias))) {
      seenUsers.add(row.user_id);
      continue;
    }

    seenUsers.add(row.user_id);
    aliases.forEach((alias) => names.add(alias));
    extra.push({
      key: `app:${row.user_id}`,
      name,
      photo: row.avatar_url,
      href: `/profiles/${row.user_id}`,
      points,
      historical: false,
    });
  }

  return [...people, ...extra].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

export function leaderboardHref(href: string | null): string | null {
  if (!href) return null;
  if (href.startsWith("/profiles/")) return href;
  if (href.startsWith("/")) return `${RHOZE_SITE_ORIGIN}${href}`;
  return href;
}

export function isAppLeaderboardPerson(person: BoardPerson): boolean {
  return person.key.startsWith("app:");
}
