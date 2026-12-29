/**
 * Real Rhozeland stills and the compressed Holy Water loop used on the homepage.
 * Cozal files already live in the repo. Other artists are optimized copies.
 */
export const HOME_LOOP = {
  src: "/home/holy-water-loop.mp4",
  poster: "/home/holy-water-poster.jpg",
} as const;

export const COZAL_RELEASES = [
  { title: "Holy Water", src: "/projects/cozal/holy-water.jpg" },
  { title: "Lisa", src: "/projects/cozal/lisa.jpg" },
  { title: "Angels in the Snow", src: "/projects/cozal/angels-in-the-snow.jpg" },
  { title: "The Greatest Gift", src: "/projects/cozal/greatest-gift.jpg" },
  { title: "Sefra", src: "/projects/cozal/sefra.jpg" },
] as const;

export const COZAL_GALLERY = [
  { src: "/projects/cozal/run/portrait-01.jpg", caption: "Cozal, blue" },
  { src: "/projects/cozal/run/portrait-03.jpg", caption: "Cozal, orange" },
  { src: "/home/cozal-hood.webp", caption: "Holy Water" },
  { src: "/projects/cozal/run/portrait-05.jpg", caption: "Cozal, cyan" },
  { src: "/home/cozal-jacket.webp", caption: "Cozal, cyan" },
  { src: "/projects/cozal/run/portrait-06.jpg", caption: "Cozal, red" },
] as const;

export const HOME_ARTISTS = [
  { name: "Cozal", src: "/projects/cozal/run/portrait-04.jpg", href: "/pitch/cozal-live-run", position: "object-top" },
  { name: "Ess B", src: "/home/ess-b.webp", href: "/pitch?view=grid", position: "object-[center_20%]" },
  { name: "JSAL", src: "/home/jsal.webp", href: "/pitch?view=grid", position: "object-[center_30%]" },
  { name: "Carina", src: "/home/carina.webp", href: "/pitch?view=grid", position: "object-[center_70%]" },
  { name: "Semiah", src: "/home/semiah.webp", href: "/pitch?view=grid", position: "object-center" },
  { name: "Fingaz", src: "/home/fingaz.webp", href: "/pitch?view=grid", position: "object-[center_35%]" },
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
