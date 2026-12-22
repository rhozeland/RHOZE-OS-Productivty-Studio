/**
 * Leaderboard reads.
 *
 * rhozeland.com (`hdlpvcsxyxirywjkhsui`) and rhozeland.app
 * (`puielauovddatgqvgxdy`) are different Supabase projects.
 *
 * The public board on rhozeland.com is:
 *   - RPC `creator_standings()`  (anon)
 *   - `community_leaderboard` rows with `published_at` set, top 100 by points
 * merged by `allTimePeople`.
 *
 * rhozeland.app reward credits live in `credit_transactions` and are private
 * under RLS. `app_contribution_standings()` (see
 * supabase/migrations/20261218130100_app_contribution_standings.sql) publishes
 * the aggregate for public profiles. Until that migration is applied, the
 * board is exactly the rhozeland.com board, plus the signed-in member's own
 * public reward total (readable under existing RLS).
 */
import { supabase } from "@/integrations/supabase/client";
import {
  allTimePeople,
  mergeAppStandings,
  normalizeLeaderboardName,
  type AppStanding,
  type BoardPerson,
  type Historical,
  type Standing,
} from "@/lib/leaderboard";

const RHOZE_SUPABASE_URL = (
  import.meta.env.VITE_RHOZE_SUPABASE_URL || "https://hdlpvcsxyxirywjkhsui.supabase.co"
).replace(/\/$/, "");

/** Publishable anon key already shipped in the public rhozeland.com site. */
const RHOZE_SUPABASE_ANON_KEY =
  import.meta.env.VITE_RHOZE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhkbHB2Y3N4eXhpcnl3amtoc3VpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MTAwMzQsImV4cCI6MjA5Mjk4NjAzNH0.mfI7RcFIMUEH3QzxhtYI7Z2gkm-V2VdKAcGaF6p523w";

export type LoadedLeaderboard = {
  people: BoardPerson[];
  /** True once `app_contribution_standings` answers. False until that migration is applied. */
  appBoardAvailable: boolean;
  /** The signed-in member's public row, when their name or app id is on the board. */
  self: BoardPerson | null;
};

const rhozeHeaders = {
  apikey: RHOZE_SUPABASE_ANON_KEY,
  Authorization: `Bearer ${RHOZE_SUPABASE_ANON_KEY}`,
  Accept: "application/json",
  "Content-Type": "application/json",
};

async function fetchCreatorStandings(): Promise<Standing[]> {
  const response = await fetch(`${RHOZE_SUPABASE_URL}/rest/v1/rpc/creator_standings`, {
    method: "POST",
    headers: rhozeHeaders,
    body: "{}",
  });
  if (!response.ok) {
    throw new Error(`creator_standings failed (${response.status})`);
  }
  const data = (await response.json()) as Standing[];
  if (!Array.isArray(data)) throw new Error("creator_standings returned an unexpected payload");
  return data;
}

async function fetchCommunityLeaderboard(): Promise<Historical[]> {
  const params = new URLSearchParams({
    select: "id,username,points",
    order: "points.desc",
    limit: "100",
  });
  params.append("published_at", "not.is.null");
  const response = await fetch(
    `${RHOZE_SUPABASE_URL}/rest/v1/community_leaderboard?${params.toString()}`,
    { headers: rhozeHeaders },
  );
  if (!response.ok) {
    throw new Error(`community_leaderboard failed (${response.status})`);
  }
  const data = (await response.json()) as Historical[];
  if (!Array.isArray(data)) throw new Error("community_leaderboard returned an unexpected payload");
  return data;
}

function asAppStanding(row: {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  points: number | string;
}): AppStanding | null {
  const points = Number(row.points);
  if (!row.user_id || !Number.isFinite(points) || points <= 0) return null;
  return {
    user_id: row.user_id,
    display_name: row.display_name || row.username || "Creator",
    username: row.username,
    avatar_url: row.avatar_url,
    points,
  };
}

async function fetchAppBoard(): Promise<{ rows: AppStanding[]; available: boolean }> {
  // The standings function is not in the generated database types yet, so the call is typed here.
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string) => Promise<{ data: Parameters<typeof asAppStanding>[0][] | null; error: unknown }>;
  }).rpc("app_contribution_standings");
  if (error || !Array.isArray(data)) return { rows: [], available: false };
  return {
    available: true,
    rows: data.flatMap((row) => {
      const standing = asAppStanding(row);
      return standing ? [standing] : [];
    }),
  };
}

async function fetchOwnPublicRewards(userId: string): Promise<{ standing: AppStanding | null; aliases: string[] }> {
  const [profileRes, txRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, username, avatar_url, is_public, ban_status")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("credit_transactions")
      .select("amount")
      .eq("user_id", userId)
      .eq("type", "reward")
      .gt("amount", 0),
  ]);

  if (profileRes.error || txRes.error || !profileRes.data) return { standing: null, aliases: [] };
  const profile = profileRes.data;
  const aliases = [profile.display_name, profile.username]
    .filter((value): value is string => Boolean(value && value.trim()))
    .map((value) => normalizeLeaderboardName(value));

  if (profile.is_public !== true) return { standing: null, aliases: [] };
  if (profile.ban_status && profile.ban_status !== "active") return { standing: null, aliases: [] };

  const points = (txRes.data ?? []).reduce((sum, row) => sum + Number(row.amount), 0);
  return {
    aliases,
    standing: asAppStanding({
      user_id: userId,
      display_name: profile.display_name,
      username: profile.username,
      avatar_url: profile.avatar_url,
      points,
    }),
  };
}

export async function loadUnifiedLeaderboard(userId: string | null): Promise<LoadedLeaderboard> {
  const [standings, history, appBoard, own] = await Promise.all([
    fetchCreatorStandings(),
    fetchCommunityLeaderboard(),
    fetchAppBoard(),
    userId ? fetchOwnPublicRewards(userId) : Promise.resolve({ standing: null, aliases: [] as string[] }),
  ]);

  const appRows = [...appBoard.rows];
  if (own.standing) appRows.push(own.standing);

  const people = mergeAppStandings(allTimePeople(standings, history), appRows);
  const aliasSet = new Set(own.aliases);
  const self =
    people.find((person) => person.key === `app:${userId}`) ??
    people.find((person) => aliasSet.has(normalizeLeaderboardName(person.name))) ??
    null;

  return {
    people,
    appBoardAvailable: appBoard.available,
    self,
  };
}
