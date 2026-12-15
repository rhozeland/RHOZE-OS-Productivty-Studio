/**
 * House demos shown when the pitch tables are not reachable yet.
 * The same rows are inserted by the migration, so the room matches after it runs.
 */
import type { MemberRow, MilestoneRow, PitchRow, ReceiptRow } from "@/lib/pitch-db";

const CREATOR = "00000000-0000-4000-8000-00000000d3a0";

/** Stable id for the Cozal house pitch, in the database and in this fallback. */
export const COZAL_PITCH_ID = "33333333-3333-4333-8333-333333333333";
export const RHOZELAND_PITCH_ID = "55555555-5555-4555-8555-555555555555";
/** Session photo with no baked-in title. Replaces the glass orb on the house card. */
export const HOUSE_SESSION_PHOTO = "/projects/cozal/studio.jpg";

export type TrackWork = {
  title: string;
  views: number;
  source: string;
  as_of: string;
  url?: string;
  case_study?: string;
};

export type PressItem = { title: string; outlet?: string; url?: string };
export type Audience = { who?: string; where?: string };
export type PitchMediaItem = { id: string; kind: "video" | "image"; url: string; caption: string; sort: number };

/** YouTube view counts supplied 15 Dec 2026. Links only where a public page is on file. */
export const COZAL_TRACK: TrackWork[] = [
  { title: "Sefra", views: 101029, source: "YouTube", as_of: "2026-12-15", url: "https://www.youtube.com/watch?v=WLpDRh8JsxY", case_study: "https://www.rhozeland.com/project/sefra-cozal" },
  { title: "Holy Water", views: 60087, source: "YouTube", as_of: "2026-12-15", url: "https://www.youtube.com/watch?v=VPLyATcs7fE", case_study: "https://www.rhozeland.com/project/holy-water-cozal" },
  { title: "My Greatest Gift Of Life", views: 33916, source: "YouTube", as_of: "2026-12-15" },
  { title: "Lisa", views: 21204, source: "YouTube", as_of: "2026-12-15" },
];

export const COZAL_MEDIA: PitchMediaItem[] = [
  { id: "cozal-media-0", kind: "image", url: "/projects/cozal/holy-water.jpg", caption: "Holy Water, final", sort: 0 },
  { id: "cozal-media-1", kind: "image", url: "/projects/cozal/lisa.jpg", caption: "Lisa, final", sort: 1 },
  { id: "cozal-media-2", kind: "image", url: "/projects/cozal/angels-in-the-snow.jpg", caption: "Angels in the Snow, final", sort: 2 },
  { id: "cozal-media-3", kind: "image", url: "/projects/cozal/greatest-gift.jpg", caption: "My Greatest Gift of Life, final", sort: 3 },
  { id: "cozal-media-4", kind: "image", url: "/projects/cozal/studio.jpg", caption: "Behind the scenes", sort: 4 },
];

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
    id: COZAL_PITCH_ID,
    creator_id: CREATOR,
    slug: "cozal-live-run",
    title: "Cozal: Live Run",
    summary: "Cozal is taking his music on the road. Back a run of live shows across Ontario, with the marketing and content to grow every stop.",
    cover: "/projects/cozal/holy-water.jpg",
    goal_cad: 10000,
    deadline: "2027-02-13T23:59:59Z",
    rewards: [
      { name: "Supporter", min_cad: 15, description: "Your name in the recap credits, and early access to the recap film.", limit: null },
      { name: "Front row", min_cad: 35, description: "A presale ticket to a show, plus Supporter perks.", limit: null },
      { name: "Collector", min_cad: 75, description: "Signed merch and exclusive live recordings, plus Front row perks.", limit: null },
      { name: "Inner circle", min_cad: 150, description: "A meet and greet at a show, plus everything above.", limit: null },
    ],
    tokenize_interest: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Cozal, Toronto, made with Rhozeland",
    story: "Cozal has built his catalog with Rhozeland: Lisa, Oba Oba, Angels In The Snow, Holy Water, Sefra and My Greatest Gift Of Life, with Sefra past 100,000 YouTube views. The next step is the stage. This run funds the shows and the marketing behind them, so every performance reaches new fans and comes back as content.",
    contribution: "Marketing for the run is included.",
  },
];

export const COZAL_PACKAGES: { id: string; name: string; amount_cad: number; deliverables: string[] }[] = [
  {
    id: "33333333-3333-4333-8333-000000000501",
    name: "Show partner",
    amount_cad: 500,
    deliverables: ["Logo on stage visuals at one show", "Shoutout from stage", "3 tagged posts"],
  },
  {
    id: "33333333-3333-4333-8333-000000000502",
    name: "Content partner",
    amount_cad: 1500,
    deliverables: ["Product placed in tour content", "One branded short", "6 months usage rights", "Reach report"],
  },
  {
    id: "33333333-3333-4333-8333-000000000503",
    name: "Presenting partner",
    amount_cad: 3000,
    deliverables: ["Presented by on all tour content", "Banner at every show", "Three branded shorts", "Reach report"],
  },
];

function phase(
  pitchId: string,
  order: number,
  name: string,
  title: string,
  date: string | null,
  percent: number,
  status: string,
  amount: number | null = null,
): MilestoneRow {
  return {
    id: `${pitchId.slice(0, 8)}-phase-${order}`,
    pitch_id: pitchId,
    phase: name,
    title,
    target_date: date,
    amount_cad: amount,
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
  phase(COZAL_PITCH_ID, 0, "Booking and routing", "Lock venues and dates, plan the route.", null, 15, "planned", 1500),
  phase(COZAL_PITCH_ID, 1, "Rehearsal and show production", "Band rehearsals, live arrangements, stage visuals.", null, 25, "planned", 2500),
  phase(COZAL_PITCH_ID, 2, "Marketing rollout and content", "Tour trailer, short-form content, paid promo in each city.", null, 30, "planned", 3000),
  phase(COZAL_PITCH_ID, 3, "The shows", "Travel, crew and gear for each stop.", null, 25, "planned", 2500),
  phase(COZAL_PITCH_ID, 4, "Recap release", "A live recap film and live recordings for backers.", null, 5, "planned", 500),
  phase(RHOZELAND_PITCH_ID, 0, "Production kit and crew", "Cameras, sound, and the people who run the day.", null, 40, "planned", 16000),
  phase(RHOZELAND_PITCH_ID, 1, "Artist and brand projects", "The work made with artists and brands.", null, 30, "planned", 12000),
  phase(RHOZELAND_PITCH_ID, 2, "RhozeOS launch in Toronto", "Open the live project OS in the city.", null, 20, "planned", 8000),
  phase(RHOZELAND_PITCH_ID, 3, "Showcase and recap", "A public showing and a recap of the season.", null, 10, "planned", 4000),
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
