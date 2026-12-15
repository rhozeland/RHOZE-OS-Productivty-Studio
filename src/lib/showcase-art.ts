type ShowcaseRelease = { title: string; detail: string; href?: string; image?: string };
type ShowcaseStill = { src: string; caption: string };

export type ArtInput = {
  id: string;
  name: string;
  story: string;
  releases: ShowcaseRelease[];
};

export type PresentedArt = {
  oneLiner: string;
  place: string;
  image: string | null;
  imageNote: string | null;
  gallery: ShowcaseStill[];
  releases: ShowcaseRelease[];
};

type ArtRow = {
  oneLiner: string;
  place: string;
  image: string | null;
  imageNote: string | null;
  gallery: ShowcaseStill[];
  releases: ShowcaseRelease[];
};

const EMPTY_ART: ArtRow = {
  oneLiner: "",
  place: "Toronto",
  image: null,
  imageNote: null,
  gallery: [],
  releases: [],
};

const COZAL_GALLERY: ShowcaseStill[] = [
  { src: "/projects/cozal/lisa.jpg", caption: "Lisa" },
  { src: "/projects/cozal/angels-in-the-snow.jpg", caption: "Angels in the Snow" },
  { src: "/projects/cozal/holy-water.jpg", caption: "Holy Water" },
  { src: "/projects/cozal/greatest-gift.jpg", caption: "My Greatest Gift of Life" },
  { src: "/projects/cozal/studio.jpg", caption: "Session / JW Marriott" },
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

const ART: Record<string, ArtRow> = {
  "solstalgia-mall": {
    oneLiner: "",
    place: "Produced in Toronto",
    image: SOLSTALGIA_GALLERY[0].src,
    imageNote: "In-game still from the live build.",
    gallery: SOLSTALGIA_GALLERY,
    releases: [],
  },
  "server-incognito": {
    oneLiner: "",
    place: "Vector Festival, Toronto",
    image: "/projects/server-incognito/cover.jpg",
    imageNote: "Still from the Server Incognito installation.",
    gallery: [
      { src: "/projects/server-incognito/cover.jpg", caption: "Installation still" },
      { src: "/projects/server-incognito/loop.gif", caption: "Installation loop" },
    ],
    releases: [],
  },
  cozal: {
    oneLiner: "Cozal is taking his music on the road. Back a run of live shows across Ontario, with the marketing and content to grow every stop.",
    place: "Toronto",
    image: "/projects/cozal/holy-water.jpg",
    imageNote: "Holy Water, from the live run.",
    gallery: COZAL_GALLERY,
    releases: [],
  },
  ooak: {
    oneLiner: "Saint Flair West, The Mask, and At The Shop. Produced with Rhozeland in Toronto.",
    place: "Toronto",
    image: "/projects/ooak/cover.jpg",
    imageNote: "A frame for the pitch. The releases are Saint Flair West, The Mask, and At The Shop.",
    gallery: [{ src: "/projects/ooak/cover.jpg", caption: "Session frame" }],
    releases: [],
  },
};

const COZAL_EXTRAS: ShowcaseRelease[] = [
  { title: "Lisa", detail: "Catalog visual from the Rhozeland creative house archive.", image: "/projects/cozal/lisa.jpg" },
  { title: "Angels in the Snow", detail: "Catalog visual from the Rhozeland creative house archive.", image: "/projects/cozal/angels-in-the-snow.jpg" },
  { title: "My Greatest Gift of Life", detail: "Catalog visual from the Rhozeland creative house archive.", image: "/projects/cozal/greatest-gift.jpg" },
  { title: "JW Marriott session", detail: "JW Marriott work with Cozal in Toronto.", image: "/projects/cozal/studio.jpg" },
];

const COZAL_ORDER = ["Lisa", "Angels in the Snow", "Holy Water", "Sefra", "My Greatest Gift of Life", "JW Marriott session"];

function lookup(id: string): ArtRow {
  return ART[id] ?? EMPTY_ART;
}

function storyLine(art: ArtRow, project: ArtInput): string {
  if (art.oneLiner) return art.oneLiner;
  if (project.story) return project.story;
  return project.name;
}

function cozalReleases(mapped: ShowcaseRelease[]): ShowcaseRelease[] {
  const byTitle = new Map(mapped.map((release) => [release.title, withHolyWater(release)]));
  for (const extra of COZAL_EXTRAS) byTitle.set(extra.title, extra);
  return COZAL_ORDER.flatMap((title) => {
    const row = byTitle.get(title);
    return row ? [row] : [];
  });
}

function withHolyWater(release: ShowcaseRelease): ShowcaseRelease {
  if (release.title !== "Holy Water") return release;
  return { ...release, image: "/projects/cozal/holy-water.jpg" };
}

function releasesFor(project: ArtInput): ShowcaseRelease[] {
  if (project.id !== "cozal") return project.releases;
  return cozalReleases(project.releases);
}

export function presentProject(project: ArtInput): PresentedArt {
  const art = lookup(project.id);
  return {
    oneLiner: storyLine(art, project),
    place: art.place,
    image: art.image,
    imageNote: art.imageNote,
    gallery: art.gallery,
    releases: releasesFor(project),
  };
}
