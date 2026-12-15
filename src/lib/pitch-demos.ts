/**
 * House demos shown when the pitch tables are not reachable yet.
 * The same rows are inserted by the migration, so the room matches after it runs.
 */
import type { MemberRow, MilestoneRow, PitchRow, ReceiptRow } from "@/lib/pitch-db";

const CREATOR = "00000000-0000-4000-8000-00000000d3a0";

export const HOUSE_PITCHES: PitchRow[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    creator_id: CREATOR,
    slug: "solstalgia-mall-demo",
    title: "Solstalgia Mall",
    summary: "A playable 90s mall in the browser, produced by Rhozeland in Toronto.",
    cover: "/solstalgia/stills/keyart-mall-facade.webp",
    goal_cad: 25000,
    deadline: "2027-06-01T23:59:59Z",
    rewards: [
      { name: "Mall key", min_cad: 25, description: "Your name in the shopper club credits.", limit: 200 },
      { name: "Concourse night", min_cad: 100, description: "A still from the live build, signed by the house.", limit: 40 },
    ],
    tokenize_interest: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Rhozeland",
    story: "A mall you can walk. The lights, the food court, and the roof are already in the build.",
    cultural_context: "A Toronto reading of a 90s mall, made to be played in a browser.",
    contribution: "Rhozeland produced the world, the stills, and the release plan.",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    creator_id: CREATOR,
    slug: "server-incognito-demo",
    title: "Server Incognito",
    summary: "An installation from the Rhozeland creative house at Vector Festival, Toronto.",
    cover: "/projects/server-incognito/cover.jpg",
    goal_cad: 12000,
    deadline: "2027-04-15T23:59:59Z",
    rewards: [{ name: "Room note", min_cad: 40, description: "A printed note from the installation.", limit: 80 }],
    tokenize_interest: true,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Rhozeland",
    story: "A room that keeps its name to itself. The work is the installation, not a ticker.",
    cultural_context: "Shown at Vector Festival in Toronto.",
    contribution: "The house built the room and keeps the archive.",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    creator_id: CREATOR,
    slug: "cozal-catalog-demo",
    title: "Cozal catalog",
    summary: "Holy Water and the catalog pictures, made with Rhozeland in Toronto.",
    cover: "/projects/cozal/holy-water.jpg",
    goal_cad: 8000,
    deadline: "2027-03-01T23:59:59Z",
    rewards: [{ name: "Catalog print", min_cad: 50, description: "A print from the catalog session.", limit: 30 }],
    tokenize_interest: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Rhozeland",
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    creator_id: CREATOR,
    slug: "ooak-session-demo",
    title: "Ooak session",
    summary: "Saint Flair West, The Mask, and At The Shop, produced with Rhozeland in Toronto.",
    cover: "/projects/ooak/cover.jpg",
    goal_cad: 15000,
    deadline: "2027-08-01T23:59:59Z",
    rewards: [{ name: "Session frame", min_cad: 75, description: "A frame from the session.", limit: 25 }],
    tokenize_interest: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Rhozeland",
  },
];

function phase(pitchId: string, order: number, name: string, title: string, date: string, percent: number, status: string): MilestoneRow {
  return {
    id: `${pitchId.slice(0, 8)}-phase-${order}`,
    pitch_id: pitchId,
    phase: name,
    title,
    target_date: date,
    amount_cad: null,
    percent_of_goal: percent,
    status,
    sort_order: order,
  };
}

export const HOUSE_MILESTONES: MilestoneRow[] = [
  phase(HOUSE_PITCHES[0].id, 0, "Pre-production", "Mall plan", "2027-01-15", 15, "verified"),
  phase(HOUSE_PITCHES[0].id, 1, "Production", "Playable floors", "2027-03-01", 45, "in_progress"),
  phase(HOUSE_PITCHES[0].id, 2, "Release", "Public build", "2027-05-01", 25, "planned"),
  phase(HOUSE_PITCHES[0].id, 3, "Distribution", "House screenings", "2027-06-01", 15, "planned"),
];

export const HOUSE_MEMBERS: MemberRow[] = HOUSE_PITCHES.map((pitch) => ({
  id: `${pitch.id}-house`,
  pitch_id: pitch.id,
  user_id: null,
  email: null,
  display_name: "Rhozeland",
  role: "Creative house",
  split_percent: 100,
}));

export const HOUSE_RECEIPTS: ReceiptRow[] = [
  {
    id: "11111111-1111-4111-8111-aaaaaaaaaaaa",
    pitch_id: HOUSE_PITCHES[0].id,
    milestone_id: HOUSE_MILESTONES[0].id,
    proof: "/solstalgia/stills/keyart-mall-facade.webp",
    verified_by: CREATOR,
    verified_at: "2026-12-10T15:00:00Z",
    amount_cad: 3750,
    cad_sol_rate: null,
    rate_at: null,
  },
];

export function housePitch(id: string | undefined): PitchRow | null {
  return HOUSE_PITCHES.find((pitch) => pitch.id === id) ?? null;
}
