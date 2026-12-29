/**
 * Real Rhozeland stills for the homepage.
 * Each section uses a different photo so nothing repeats on this page.
 */
/** High-energy Rhozeland clips. Desktop and phone crops keep faces clear of the copy panel. */
export const HERO_CLIPS = [
  {
    src: "/rz/cozal-sefra-scene-loop.mp4",
    poster: "/rz/cozal-sefra-scene-poster.jpg",
    caption: "Sefra · Cozal",
    cropDesk: "50% 0%",
    cropPhone: "50% 8%",
  },
  {
    src: "/rz/ch04-rising-phoenix-loop.mp4",
    poster: "/rz/ch04-rising-phoenix-poster.jpg",
    caption: "Rising Phoenix · JSAL",
    cropDesk: "38% 42%",
    cropPhone: "42% 36%",
  },
  {
    src: "/rz/ch05-community-loop.mp4",
    poster: "/rz/ch05-community-poster.jpg",
    caption: "Rhozeland community night",
    cropDesk: "72% 38%",
    cropPhone: "68% 28%",
  },
  {
    src: "/rz/ess-b-hero-loop.mp4",
    poster: "/rz/ess-b-hero.jpg",
    caption: "Ess B",
    cropDesk: "58% 32%",
    cropPhone: "50% 22%",
  },
  {
    src: "/rz/carina-lucky-charm-loop.mp4",
    poster: "/rz/carina-lucky-charm-toronto.jpg",
    caption: "Lucky Charm · Carina",
    cropDesk: "70% 48%",
    cropPhone: "62% 42%",
  },
  {
    src: "/rz/ch04-sefra-cozal-loop.mp4",
    poster: "/rz/ch04-sefra-cozal-poster.jpg",
    caption: "Sefra · Cozal",
    cropDesk: "55% 30%",
    cropPhone: "50% 22%",
  },
] as const;

/** Demo lead still is the Sefra scene poster, not the cyan studio portrait. */
export const DEMO_MEDIA = {
  cyan: "/rz/cozal-sefra-scene-poster.jpg",
  wall: "/rz/cozal-holy-water-wall.jpg",
  sefra: "/rz/cozal-sefra-portrait.jpg",
  cover: "/rz/cozal-holy-water-cover.jpg",
} as const;

export const COZAL_RELEASES = [
  { title: "Holy Water", src: "/rz/cozal-holy-water-cover.jpg" },
  { title: "Lisa", src: "/rz/cozal-lisa-cover.jpg" },
  { title: "Angels in the Snow", src: "/rz/cozal-angels-in-the-snow-cover.jpg" },
  { title: "Sefra", src: "/rz/cozal-sefra-portrait.jpg" },
] as const;

/** Flagship rail stills that do not appear in the hero or demo. */
export const COZAL_GALLERY = [
  { src: "/rz/cozal-holy-water-hood-close.jpg", alt: "Cozal, close hooded portrait", cap: "Cozal", caption: "Cozal" },
  { src: "/rz/cozal-portrait-blue-side.jpg", alt: "Cozal seated side-on in light blue", cap: "Cozal", caption: "Cozal" },
  { src: "/rz/cozal-studio-session.jpg", alt: "Behind the scenes of a Cozal recording session", cap: "Recording session", caption: "Recording session" },
  { src: "/rz/cozal-portrait-red-close.jpg", alt: "Cozal, close portrait in sunglasses and scarf on red", cap: "Cozal", caption: "Cozal" },
] as const;

export const WHO_CARDS = [
  { role: "fan", title: "Fans", body: "Back a project, pick a reward, and follow the work.", src: "/rz/semiah-live-01.jpg", alt: "Semiah performing live" },
  { role: "brand", title: "Brands", body: "Meet artists and offer a brand package.", src: "/rz/ch04-runners-club.webp", alt: "Runner's Club campaign still" },
  { role: "artist", title: "Artists and creators", body: "Share a plan and bring your audience along.", src: "/rz/ess-b-hero.jpg", alt: "Ess B" },
] as const;

export const ARTIST_RAIL = [
  { src: "/rz/cozal-portrait-blue-seated.jpg", alt: "Cozal seated on a stool in a light blue puffer", cap: "Cozal" },
  { src: "/rz/we-the-ones-hero.jpg", alt: "Fingaz outdoors in a park", cap: "Fingaz" },
  { src: "/rz/jsal-hero.jpg", alt: "JSAL outdoors by the water", cap: "JSAL" },
  { src: "/rz/carina-lucky-charm-rooftop.jpg", alt: "Carina on a rooftop", cap: "Carina" },
  { src: "/rz/semiah-live-03.jpg", alt: "Semiah on stage", cap: "Semiah" },
  { src: "/rz/palapa-toronto-ferry.jpg", alt: "Palapa Tours, Toronto ferry on the lake", cap: "Palapa Tours" },
] as const;

export const EVENT_STILL = "/rz/ch05-community-night-guests.webp";

/** Same reward names and prices as Cozal: Live Run. The demo never charges. */
export const DEMO_REWARDS = [
  { name: "Front Row", amount: "CA$25", detail: "Your name in the thank-you credits and the recap of the Live Run." },
  { name: "Backstage", amount: "CA$100", detail: "Everything in Front Row, plus a behind-the-scenes cut from the live sessions." },
  { name: "Producer Circle", amount: "CA$500", detail: "Everything in Backstage, plus a supporter credit and a private listening session." },
] as const;

/** Same brand packages as the Cozal pitch. A demo request does not send or charge. */
export const DEMO_PACKAGES = [
  { name: "Presenting partner", detail: "Naming on the Live Run, logo on stream and recap, a branded segment, short-form videos and photos." },
  { name: "Session partner", detail: "One live session carries your brand, with short-form videos and photos cut for your channels." },
  { name: "Content partner", detail: "Short-form videos and photos made for your brand using the Live Run footage." },
] as const;
