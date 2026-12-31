/**
 * House demos shown when the pitch tables are not reachable yet.
 * The same rows are inserted by the migration, so the room matches after it runs.
 */
import type { MemberRow, MilestoneRow, PitchRow, ReceiptRow } from "@/lib/pitch-db";

const CREATOR = "00000000-0000-4000-8000-00000000d3a0";

/** Stable id for the Cozal house pitch, in the database and in this fallback. */
export const COZAL_PITCH_ID = "33333333-3333-4333-8333-333333333333";
export const RHOZELAND_PITCH_ID = "55555555-5555-4555-8555-555555555555";
export const SOLSTALGIA_PITCH_ID = "11111111-1111-4111-8111-111111111111";
export const SERVER_PITCH_ID = "22222222-2222-4222-8222-222222222222";
export const FUS_PITCH_ID = "66666666-6666-4666-8666-666666666666";
/** Rhozeland community night. The old production still was a Sefra performer, not the house. */
export const HOUSE_SESSION_PHOTO = "/rz/ch05-community-night-guests.webp";

export type TrackWork = {
  title: string;
  source: string;
  as_of: string;
  views?: number;
  impressions?: number;
  detail?: string;
  url?: string;
  case_study?: string;
};

export type PressItem = { title: string; outlet?: string; url?: string };
export type Audience = { who?: string; where?: string };
export type PitchMediaItem = {
  id: string;
  kind: "video" | "image";
  url: string;
  caption: string;
  sort: number;
  /** Every tile fills its frame. Face-safe crops live in mediaFocus. */
  fit?: "contain" | "cover";
  poster?: string;
  hero?: boolean;
  /** Put the pitch title under the picture so it does not cover the art. */
  stack?: boolean;
};

/** YouTube view counts supplied 15 Dec 2026. Links only where a public page is on file. */
export const COZAL_TRACK: TrackWork[] = [
  { title: "Sefra", views: 101029, source: "YouTube", as_of: "2026-12-15", url: "https://www.youtube.com/watch?v=WLpDRh8JsxY", case_study: "https://www.rhozeland.com/project/sefra-cozal" },
  { title: "Holy Water", views: 60087, source: "YouTube", as_of: "2026-12-15", url: "https://www.youtube.com/watch?v=VPLyATcs7fE", case_study: "https://www.rhozeland.com/project/holy-water-cozal" },
  { title: "My Greatest Gift Of Life", views: 33916, source: "YouTube", as_of: "2026-12-15" },
  { title: "Lisa", views: 21204, source: "YouTube", as_of: "2026-12-15" },
];

/** Cozal only. No family photo, no cropped single art. Holy Water footage of Cozal is the hero. */
export const COZAL_MEDIA: PitchMediaItem[] = [
  // Composed Holy Water portrait: sunglasses, closed mouth, tunnel backdrop. The outdoor close-up is not used.
  { id: "cozal-hero", kind: "video", url: "/projects/cozal/run/loop-holy-water-cozal.mp4", poster: "/projects/cozal/run/loop-holy-water-cozal-poster.jpg", caption: "Holy Water", sort: 0, fit: "cover", hero: true, stack: true },
  // Square Holy Water art fills the tile. The crop stays on Cozal's face, left of center.
  { id: "cozal-holy-art", kind: "image", url: "/projects/cozal/run/holy-water-art.jpg", caption: "Holy Water", sort: 1, fit: "cover" },
  { id: "cozal-p1", kind: "image", url: "/projects/cozal/run/portrait-01.jpg", caption: "Cozal", sort: 3, fit: "cover" },
  { id: "cozal-p3", kind: "image", url: "/projects/cozal/run/portrait-03.jpg", caption: "Cozal", sort: 4, fit: "cover" },
  // The seated cyan portrait has empty sky above. Cover from the bottom keeps Cozal in the tile.
  { id: "cozal-p5", kind: "image", url: "/projects/cozal/run/portrait-05.jpg", caption: "Cozal", sort: 5, fit: "cover" },
  { id: "cozal-session", kind: "image", url: "/projects/cozal/run/studio-session.jpg", caption: "Recording session", sort: 6, fit: "cover" },
  // The Sefra title loop shows the project performer, not Cozal, so it stays off this page.
  { id: "cozal-jw", kind: "video", url: "/projects/cozal/run/loop-jw-marriott-muskoka.mp4", poster: "/projects/cozal/run/loop-jw-marriott-muskoka-poster.jpg", caption: "JW Marriott", sort: 8, fit: "cover" },
];

export const HOUSE_PITCHES: PitchRow[] = [
  {
    id: SOLSTALGIA_PITCH_ID,
    creator_id: CREATOR,
    slug: "solstalgia-mall",
    title: "Solstalgia Mall",
    summary: "A playable 1990s mall in the browser, made by Rhozeland in Toronto. Play it at solstalgia.online.",
    cover: "/projects/solstalgia/poster.jpg",
    goal_cad: 25000,
    deadline: "2027-06-01T23:59:59Z",
    rewards: [
      { name: "Mall key", min_cad: 25, description: "Your name in the shopper club credits.", limit: 200 },
      { name: "Concourse night", min_cad: 100, description: "A still from the live build, signed by the house.", limit: 40 },
    ],
    tokenize_interest: false,
    rhozeland_seller: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Rhozeland, with Ezra and MARV",
    story: "Solstalgia Mall is a playable liminal horror game: a 1990s department-store mall that never reopened. It runs in the browser at solstalgia.online. Rhozeland made it in Toronto with game dev Ezra. The launch livestream was Oct 31, 2026. A 14-page Roadmap Book was written in Oct 2026.",
    cultural_context: "On X, @solstalgia_mall has 80 followers and 11,163 impressions across its posts, as of Dec 15, 2026. YouTube @SolstalgiaMall has 848 views.",
    contribution: "Rhozeland led concept, the game with Ezra, trailers, and the launch livestream.",
  },
  {
    id: SERVER_PITCH_ID,
    creator_id: CREATOR,
    slug: "server-incognito",
    title: "Server Incognito",
    summary: "A temporary installation by Michael Lé at Vector Festival 2025, InterAccess, Toronto. Co-presented with LIFT.",
    cover: "/projects/server-incognito/si-still-01.jpg",
    goal_cad: 12000,
    deadline: "2027-04-15T23:59:59Z",
    rewards: [{ name: "Room note", min_cad: 40, description: "A printed note from the installation.", limit: 80 }],
    tokenize_interest: false,
    rhozeland_seller: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Michael Lé, made with Rhozeland",
    story: "Server Incognito is a temporary digital installation by Michael Lé. It is a website that only exists when the connection is lost, asking visitors to sit with absence instead of a page that never goes dark. Vector Festival 2025, InterAccess, opened July 10, 2025. Co-presented with LIFT. The press photos are by Liam Mackenzie Photography.",
    cultural_context: "A Rhozeland post on X, Aug 15, 2025, reached 618 impressions.",
    contribution: "Rhozeland led concept, the website, the window installation, and the festival application.",
  },
  {
    id: COZAL_PITCH_ID,
    creator_id: CREATOR,
    slug: "cozal-live-run",
    title: "Cozal: Live Run",
    summary: "Help Cozal take his music live and on camera, with the team behind Sefra and Holy Water.",
    cover: "/projects/cozal/holy-water.jpg",
    goal_cad: 10000,
    deadline: "2027-02-13T23:59:59Z",
    // Same fan rewards as the published Cozal deal room, so Back this matches the page.
    rewards: [
      { name: "Front Row", min_cad: 25, description: "Your name in the thank-you credits and the recap of the Live Run.", limit: null },
      { name: "Backstage", min_cad: 100, description: "Everything in Front Row, plus a behind-the-scenes cut from the live sessions before it is public.", limit: null },
      { name: "Producer Circle", min_cad: 500, description: "Everything in Backstage, plus a credit as a supporter on the main release and an invitation to a private listening session.", limit: null },
    ],
    tokenize_interest: false,
    // Cozal Live Run is the pilot Rhozeland sells.
    rhozeland_seller: true,
    status: "live",
    is_demo: true,
    created_at: "2026-12-01T00:00:00Z",
    published_at: "2026-12-01T00:00:00Z",
    creator_name: "Cozal, Toronto, made with Rhozeland",
    story: "Cozal is a Canadian singer and songwriter from Toronto. The Live Run funds live sessions and streams, filmed with Rhozeland, so each moment also becomes video. Dates and venues will be posted when they are set.",
    contribution: "Rhozeland directed, shot and finished Holy Water and Sefra.",
  },
  {
    id: FUS_PITCH_ID,
    creator_id: CREATOR,
    slug: "fus-freestyles-season-2",
    title: "FUS Freestyles: Season 2",
    summary: "A weekly livestream where Toronto rappers freestyle over the FUS instrumentals. Season 1 ran five weeks in 2025. This pitch is Season 2.",
    // Sharp frame from fus-loop-2. The flow card and the grid use this same file.
    cover: "/projects/fus/fus-card.jpg",
    goal_cad: 5000,
    deadline: "2027-03-31T23:59:59Z",
    rewards: [
      { name: "Supporter", min_cad: 10, description: "Your name with the season.", limit: null },
      { name: "Front row", min_cad: 25, description: "A closer seat to the streams, plus Supporter.", limit: null },
      { name: "Collector", min_cad: 60, description: "Signed merch from the season, plus Front row.", limit: null },
      { name: "Inner circle", min_cad: 120, description: "An on-stream shoutout and signed merch, plus everything above.", limit: null },
    ],
    tokenize_interest: false,
    rhozeland_seller: false,
    status: "live",
    is_demo: true,
    created_at: "2026-12-15T00:00:00Z",
    published_at: "2026-12-15T00:00:00Z",
    creator_name: "Rhozeland, Straightdizzy, MARV",
    story: "FUS is a Rhozeland music project: a 10-track instrumental hip-hop EP from Sep 2025, with Straightdizzy, Roosevelth and MARV, and FUS Freestyles, a weekly livestream cypher. Season 1 was five livestreams, Sep 7 to Oct 5, 2025. The EP launch post on X reached 1,688 impressions. Season 2 is the next run of the series.",
    cultural_context: "Livestream view counts were not on file as of Dec 15, 2026. The number we have is the launch post: 1,688 impressions.",
    contribution: "Rhozeland leads concept, the livestream, clipping, and the season plan.",
  },
];

// Brand packages match the published Cozal deal room. Prices stay custom quotes.
export const COZAL_PACKAGES: { id: string; name: string; amount_cad: number; deliverables: string[] }[] = [
  {
    id: "33333333-3333-4333-8333-000000000501",
    name: "Presenting partner",
    amount_cad: 0,
    deliverables: ["Naming on the Live Run, logo on stream and recap, a branded segment, short-form videos and photos."],
  },
  {
    id: "33333333-3333-4333-8333-000000000502",
    name: "Session partner",
    amount_cad: 0,
    deliverables: ["One live session carries your brand, with short-form videos and photos cut for your channels."],
  },
  {
    id: "33333333-3333-4333-8333-000000000503",
    name: "Content partner",
    amount_cad: 0,
    deliverables: ["Short-form videos and photos made for your brand using the Live Run footage."],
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

export const FUS_PACKAGES: { id: string; name: string; amount_cad: number; deliverables: string[] }[] = [
  {
    id: "66666666-6666-4666-8666-000000000501",
    name: "Episode partner",
    amount_cad: 500,
    deliverables: ["Logo in one episode's stream scenes", "Shoutout on that stream"],
  },
  {
    id: "66666666-6666-4666-8666-000000000502",
    name: "Season partner",
    amount_cad: 1500,
    deliverables: ["Logo across the season", "A clip pack from the episodes"],
  },
];

export const HOUSE_MILESTONES: MilestoneRow[] = [
  phase(SOLSTALGIA_PITCH_ID, 0, "Weekly updates", "Four streams, patch notes, and clip packs.", "2027-01-15", 15, "planned"),
  phase(SOLSTALGIA_PITCH_ID, 1, "The playable mall", "Live in the browser at solstalgia.online.", "2027-03-01", 45, "delivered"),
  phase(SOLSTALGIA_PITCH_ID, 2, "Launch livestream", "Livestream 1 was Oct 31, 2026.", "2027-05-01", 25, "delivered"),
  phase(SOLSTALGIA_PITCH_ID, 3, "Venue interest", "See-Scape said yes to a collab idea on Nov 16, 2026.", "2027-06-01", 15, "planned"),
  phase(SERVER_PITCH_ID, 0, "Vector Festival 2025", "InterAccess, opened July 10, 2025. Co-presented with LIFT.", "2025-07-10", 20, "delivered"),
  phase(SERVER_PITCH_ID, 1, "Co-presented with LIFT", "Listed with LIFT on the festival bill.", "2025-07-10", 50, "delivered"),
  phase(SERVER_PITCH_ID, 2, "Installation photos", "Press photos by Liam Mackenzie Photography.", "2025-08-09", 20, "delivered"),
  phase(SERVER_PITCH_ID, 3, "Next run", "A second venue is still being planned.", "2027-04-15", 10, "planned"),
  phase(FUS_PITCH_ID, 0, "Season planning and booking", "Lock the season plan and the artists.", null, 15, "planned", 750),
  phase(FUS_PITCH_ID, 1, "Live production", "Six episodes, cameras and the stream.", null, 45, "planned", 2250),
  phase(FUS_PITCH_ID, 2, "Clips and promotion", "Cutdowns and promotion from the episodes.", null, 30, "planned", 1500),
  phase(FUS_PITCH_ID, 3, "EP release", "The season's recorded release.", null, 10, "planned", 500),
  phase(COZAL_PITCH_ID, 0, "Booking and routing", "Lock venues and dates, plan the route.", null, 15, "planned", 1500),
  phase(COZAL_PITCH_ID, 1, "Rehearsal and show production", "Band rehearsals, live arrangements, stage visuals.", null, 25, "planned", 2500),
  phase(COZAL_PITCH_ID, 2, "Marketing rollout and content", "Tour trailer, short-form content, paid promo in each city.", null, 30, "planned", 3000),
  phase(COZAL_PITCH_ID, 3, "The shows", "Travel, crew and gear for each stop.", null, 25, "planned", 2500),
  phase(COZAL_PITCH_ID, 4, "Recap release", "A live recap film and live recordings for backers.", null, 5, "planned", 500),
  phase(RHOZELAND_PITCH_ID, 0, "Production kit and crew", "Cameras, sound, and the people who run the day.", null, 40, "planned", 16000),
  phase(RHOZELAND_PITCH_ID, 1, "Artist and brand projects", "The work made with artists and brands.", null, 30, "planned", 12000),
  phase(RHOZELAND_PITCH_ID, 2, "Rhoze launch in Toronto", "Open the live project app in the city.", null, 20, "planned", 8000),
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

export type HouseCast = { name: string; role: string; bio: string };

export const HOUSE_CAST: { pitchId: string; people: HouseCast[] }[] = [
  {
    pitchId: FUS_PITCH_ID,
    people: [
      { name: "Rhozeland", role: "Creative house", bio: "Concept, the livestream, and the EP." },
      { name: "Straightdizzy", role: "Artist", bio: "On the FUS record and the freestyle series." },
      { name: "MARV", role: "Producer", bio: "Producer, switcher and audio." },
    ],
  },
  {
    pitchId: SOLSTALGIA_PITCH_ID,
    people: [
      { name: "Michael Lé", role: "Founder and host", bio: "Founder of Rhozeland and host of the launch." },
      { name: "Ezra", role: "Game dev", bio: "Built the playable mall." },
      { name: "MARV", role: "Producer", bio: "Producer, switcher and audio." },
    ],
  },
  {
    pitchId: SERVER_PITCH_ID,
    people: [
      { name: "Michael Lé", role: "Artist", bio: "Artist and founder. Server Incognito is his installation." },
      { name: "Rhozeland", role: "Creative house", bio: "Concept, production, and the festival run." },
    ],
  },
];

export function houseCast(pitchId: string): HouseCast[] {
  return HOUSE_CAST.find((row) => row.pitchId === pitchId)?.people ?? [];
}

const FUS_TRACK: TrackWork[] = [
  { title: "FUS Freestyles", source: "Season 1", as_of: "2025-10-05", detail: "5 weekly livestreams, Sep 7 to Oct 5, 2025." },
  { title: "FUS EP", source: "SoundCloud", as_of: "2025-09-08", detail: "10 tracks, released Sep 2025." },
  { title: "EP launch post", source: "X", as_of: "2025-09-08", impressions: 1688 },
];

const SOL_TRACK: TrackWork[] = [
  { title: "Playable now", source: "solstalgia.online", as_of: "2026-12-15", detail: "Live in the browser. Launch livestream Oct 31, 2026." },
  { title: "X @solstalgia_mall", source: "X", as_of: "2026-12-15", impressions: 11163, detail: "80 followers." },
  { title: "YouTube @SolstalgiaMall", source: "YouTube", as_of: "2026-12-15", views: 848 },
];

const SI_TRACK: TrackWork[] = [
  { title: "Vector Festival 2025", source: "InterAccess", as_of: "2025-07-10", detail: "Vector Festival 2025, InterAccess, opened July 10, 2025. Co-presented with LIFT." },
  { title: "Press photos", source: "Liam Mackenzie Photography", as_of: "2025-08-09", detail: "Installation photos by Liam Mackenzie Photography." },
  { title: "X post", source: "X", as_of: "2025-08-15", impressions: 618 },
];

function stills(prefix: string, folder: string, count: number, caption: string): PitchMediaItem[] {
  return Array.from({ length: count }, (_, index) => {
    const n = String(index + 1).padStart(2, "0");
    return { id: `${prefix}-still-${n}`, kind: "image" as const, url: `${folder}/${prefix}-still-${n}.jpg`, caption, sort: index + 1 };
  });
}

/** House catalog counts supplied by the founder, 15 Dec 2026. Not Cozal songs. */
const HOUSE_CATALOG: TrackWork[] = [
  { title: "Just Call Me", views: 168560, source: "YouTube", as_of: "2026-12-15" },
  { title: "We The Ones", views: 167272, source: "YouTube", as_of: "2026-12-15" },
];

export function housePress(pitchId: string): PressItem[] {
  if (pitchId === SERVER_PITCH_ID) {
    return [{ title: "Vector Festival 2025 at InterAccess", outlet: "Co-presented with LIFT" }];
  }
  return [];
}

export function houseTrack(pitchId: string): TrackWork[] {
  if (pitchId === FUS_PITCH_ID) return FUS_TRACK;
  if (pitchId === SOLSTALGIA_PITCH_ID) return SOL_TRACK;
  if (pitchId === SERVER_PITCH_ID) return SI_TRACK;
  if (pitchId === COZAL_PITCH_ID) return COZAL_TRACK;
  if (pitchId === RHOZELAND_PITCH_ID) return HOUSE_CATALOG;
  return [];
}

export function houseMedia(pitchId: string): PitchMediaItem[] {
  if (pitchId === FUS_PITCH_ID) {
    return [
      { id: "fus-hero", kind: "image", url: "/projects/fus/fus-card.jpg", caption: "FUS Freestyles", sort: 0, fit: "cover", hero: true },
      { id: "fus-ep1", kind: "image", url: "/projects/fus/season2/episode-1.jpg", caption: "Episode 1", sort: 1, fit: "cover" },
      { id: "fus-ep2", kind: "image", url: "/projects/fus/season2/episode-2.jpg", caption: "Episode 2", sort: 2, fit: "cover" },
      { id: "fus-logo", kind: "image", url: "/projects/fus/season2/logo.png", caption: "FUS Freestyles", sort: 3, fit: "cover" },
      // The episode 3 loop is a social frame with blue bars. The episode still fills the tile and keeps the faces.
      { id: "fus-ep3", kind: "image", url: "/projects/fus/season2/episode-3.jpg", caption: "Episode 3 highlight", sort: 4, fit: "cover" },
    ];
  }
  if (pitchId === SOLSTALGIA_PITCH_ID) {
    return [
      { id: "sol-hero", kind: "video", url: "/projects/solstalgia/play/loop-mall-exterior-night.mp4", poster: "/projects/solstalgia/play/ingame-002.jpg", caption: "The mall at night", sort: 0, fit: "cover", hero: true, stack: true },
      { id: "sol-still", kind: "image", url: "/projects/solstalgia/play/ingame-002.jpg", caption: "Inside the mall", sort: 1, fit: "cover" },
      { id: "sol-play", kind: "video", url: "/projects/solstalgia/play/loop-gameplay-login.mp4", poster: "/projects/solstalgia/play/loop-gameplay-login-poster.jpg", caption: "Gameplay", sort: 1, fit: "cover" },
      { id: "sol-night", kind: "video", url: "/projects/solstalgia/play/loop-mall-exterior-night.mp4", poster: "/projects/solstalgia/play/loop-mall-exterior-night-poster.jpg", caption: "The sign at night", sort: 2, fit: "cover" },
      { id: "sol-003", kind: "image", url: "/projects/solstalgia/play/ingame-003.jpg", caption: "Rare and Arcane", sort: 3, fit: "cover" },
      { id: "sol-004", kind: "image", url: "/projects/solstalgia/play/ingame-004.jpg", caption: "The conveyor", sort: 4, fit: "cover" },
      { id: "sol-005", kind: "image", url: "/projects/solstalgia/play/ingame-005.jpg", caption: "Tech shop", sort: 5, fit: "cover" },
      { id: "sol-008", kind: "image", url: "/projects/solstalgia/play/ingame-008.jpg", caption: "GREET-BOT", sort: 6, fit: "cover" },
      { id: "sol-010", kind: "image", url: "/projects/solstalgia/play/ingame-010.jpg", caption: "Kickflip Skate Co.", sort: 7, fit: "cover" },
    ];
  }
  if (pitchId === SERVER_PITCH_ID) {
    return [
      { id: "si-hero", kind: "image", url: "/projects/server-incognito/festival/installation-p005.jpg", caption: "InterAccess window. Liam Mackenzie Photography", sort: 0, fit: "cover", hero: true },
      { id: "si-009", kind: "image", url: "/projects/server-incognito/festival/installation-p009.jpg", caption: "Liam Mackenzie Photography", sort: 1, fit: "cover" },
      { id: "si-024", kind: "image", url: "/projects/server-incognito/festival/installation-p024.jpg", caption: "Liam Mackenzie Photography", sort: 2, fit: "cover" },
      { id: "si-010", kind: "image", url: "/projects/server-incognito/festival/installation-p010.jpg", caption: "Liam Mackenzie Photography", sort: 3, fit: "cover" },
      { id: "si-021", kind: "image", url: "/projects/server-incognito/festival/installation-p021.jpg", caption: "Liam Mackenzie Photography", sort: 4, fit: "cover" },
      // The clip is tall. Cover from the lower half keeps the face in the 3:4 tile.
      { id: "si-film", kind: "video", url: "/projects/server-incognito/festival/loop-internet-art-experience.mp4", poster: "/projects/server-incognito/festival/loop-internet-art-experience-poster.jpg", caption: "An internet art experience", sort: 5, fit: "cover" },
    ];
  }
  if (pitchId === RHOZELAND_PITCH_ID) {
    return [
      { id: "rz-hero", kind: "image", url: "/projects/rhozeland/house/bts-runners-club-03.jpg", caption: "Runners Club", sort: 0, fit: "cover", hero: true },
      // Approved still. Her face sits near the left, high in the frame.
      { id: "rz-jsal", kind: "image", url: "/projects/rhozeland/house/jsal.webp", caption: "JSAL", sort: 1, fit: "cover" },
      { id: "rz-runners", kind: "image", url: "/projects/rhozeland/house/cover-runners-club-16x9.jpg", caption: "Runners Club", sort: 2, fit: "cover" },
      { id: "rz-horror", kind: "image", url: "/projects/rhozeland/house/house-of-horror.webp", caption: "House of Horror", sort: 3, fit: "cover" },
      { id: "rz-vibrant", kind: "image", url: "/projects/rhozeland/house/cover-vibrant-media-night-16x9.jpg", caption: "Vibrant", sort: 4, fit: "cover" },
      { id: "rz-vero", kind: "image", url: "/projects/rhozeland/house/cover-vero-media-mixer-16x9.jpg", caption: "Vero", sort: 5, fit: "cover" },
      { id: "rz-tbw", kind: "image", url: "/projects/rhozeland/house/cover-toronto-blockchain-week-16x9.jpg", caption: "Toronto Blockchain Week", sort: 6, fit: "cover" },
    ];
  }
  return [];
}

/** JSAL's face is left of center and high. Crops keep that point in frame. */
export function mediaFocus(id: string): string {
  if (id === "rz-jsal") return "object-[38%_20%]";
  // Composed Holy Water portrait. Keep Cozal's head in the middle of the tile.
  if (id === "cozal-hero") return "object-[50%_36%]";
  // Holy Water art puts Cozal's face left of center. Keep the eyes in the tile.
  if (id === "cozal-holy-art") return "object-[32%_40%]";
  // Portrait heads sit high. Crop from the top so the face stays in the 3:4 tile.
  if (id === "cozal-p1" || id === "cozal-p3") return "object-[50%_12%]";
  // Pin the seated portrait to the bottom so the cyan field does not swallow the tile.
  if (id === "cozal-p5") return "object-bottom";
  if (id === "cozal-session") return "object-[50%_28%]";
  // JW Marriott close-up. Keep the face and guitar in the tall tile.
  if (id === "cozal-jw") return "object-[50%_38%]";
  // Episode art puts the performers on the right. Shift the crop so their faces stay in the tile.
  if (id === "fus-ep1" || id === "fus-ep2" || id === "fus-ep3") return "object-[78%_36%]";
  // Tall tiles crop the sides of the wide still. Keep the performer's face.
  if (id === "fus-hero") return "object-[57%_22%]";
  // Installation photos are tall. Center keeps the window and the prints.
  if (id === "si-010" || id === "si-021") return "object-center";
  // The festival clip puts the face in the lower half of the tall frame.
  if (id === "si-film") return "object-[50%_78%]";
  return "";
}

export function housePlay(pitchId: string): string | null {
  if (pitchId === SOLSTALGIA_PITCH_ID) return "https://solstalgia.online";
  return null;
}
