/**
 * Real Rhozeland stills used on the homepage.
 * Hero, demo, artists, and the closing band each use a different Cozal photo.
 */
export const HERO_MEDIA = {
  // Cyan seated: full figure, looking at the camera, the colour field fills the frame.
  main: "/home/cozal-cyan-seated.jpg",
  // Studio session sits behind the portrait so the hero has a second plane.
  studio: "/home/cozal-studio.jpg",
  cover: "/home/holy-water-cover.jpg",
} as const;

/** Best full-length Cozal portrait for the product demo. */
export const DEMO_PORTRAIT = "/home/cozal-blue-stand.jpg";

/** Closing band uses the studio still, not the demo or artists portrait. */
export const CLOSE_PORTRAIT = "/home/cozal-studio.jpg";

export const COZAL_RELEASES = [
  { title: "Holy Water", src: "/projects/cozal/holy-water.jpg" },
  { title: "Lisa", src: "/projects/cozal/lisa.jpg" },
  { title: "Angels in the Snow", src: "/projects/cozal/angels-in-the-snow.jpg" },
  { title: "The Greatest Gift", src: "/projects/cozal/greatest-gift.jpg" },
  { title: "Sefra", src: "/projects/cozal/sefra.jpg" },
] as const;

/** Full-figure studio portraits only. Close-ups stay off the first gallery card. */
export const COZAL_GALLERY = [
  { src: "/projects/cozal/run/portrait-04.jpg", caption: "Cozal, standing" },
  { src: "/home/cozal-cyan-seated.jpg", caption: "Cozal, cyan" },
  { src: "/projects/cozal/run/portrait-01.jpg", caption: "Cozal, blue" },
  { src: "/projects/cozal/run/portrait-06.jpg", caption: "Cozal, red" },
  { src: "/home/cozal-wall.jpg", caption: "Holy Water" },
  { src: "/home/cozal-studio.jpg", caption: "In the studio" },
] as const;

/** Only pitches that are live on Rhoze. Cozal uses the seated portrait, not the demo still. */
export const HOME_ARTISTS = [
  { name: "Cozal", detail: "Live Run", src: "/home/cozal-blue-seated.jpg", href: "/pitch/cozal-live-run", position: "object-top" },
  { name: "FUS Freestyles", detail: "Season 2", src: "/projects/fus/fus-card.jpg", href: "/pitch/fus-freestyles-season-2", position: "object-[center_40%]" },
] as const;

/** Same reward names and prices as Cozal: Live Run. The demo never charges. */
export const DEMO_REWARDS = [
  { name: "Front Row", amount: 25, detail: "Your name in the thank-you credits and the recap of the Live Run." },
  { name: "Backstage", amount: 100, detail: "Everything in Front Row, plus a behind-the-scenes cut from the live sessions." },
  { name: "Producer Circle", amount: 500, detail: "Everything in Backstage, plus a supporter credit and a private listening session." },
] as const;

/** Same brand packages as the Cozal pitch. A demo request does not send or charge. */
export const DEMO_PACKAGES = [
  { name: "Presenting partner", detail: "Naming on the Live Run, logo on stream and recap, a branded segment, short-form videos and photos." },
  { name: "Session partner", detail: "One live session carries your brand, with short-form videos and photos cut for your channels." },
  { name: "Content partner", detail: "Short-form videos and photos made for your brand using the Live Run footage." },
] as const;
