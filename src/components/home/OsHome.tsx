/**
 * Home is the front door. The waitlist sits in the hero, then a short Cozal demo.
 * Who it is for and how it works live inside that demo, so the page stays short.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PRODUCT_NAME } from "@/lib/product-name";
import { CurvedGallery } from "@/components/home/CurvedGallery";
import { HomeDemo } from "@/components/home/HomeDemo";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeNav } from "@/components/home/HomeNav";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { COZAL_RELEASES, HOME_ARTISTS } from "@/components/home/home-media";

const OsHome = () => {
  const { user } = useAuth();
  const showSticky = useStickyWaitlist();
  const demoInView = useDemoInView();

  return (
    <div className="bg-[#F4F6F7] text-[#231F20]">
      <HomeNav signedIn={!!user} />
      <HomeHero />
      <HomeDemo />
      <Flagship />
      <Artists />
      <EventBand />
      <HomeFooter />
      {/* The sticky join bar stays off the demo so it cannot cover See rewards. */}
      {showSticky && !demoInView && !user && <StickyJoin />}
    </div>
  );
};

function Flagship() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-24" aria-labelledby="cozal-flagship">
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-[#231F20]/70">Open now</p>
        <h2 id="cozal-flagship" className="mt-3 text-[32px] font-medium tracking-tight sm:text-5xl">Cozal: Live Run</h2>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-[#231F20]/80">
          Cozal is taking the music from Holy Water and Sefra into a live run, filmed with the same team.
        </p>
        <Link to="/pitch/cozal-live-run" className="mt-6 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
          Open Cozal: Live Run
        </Link>
        <ul className="mt-8 grid max-w-xl grid-cols-5 gap-2">
          {COZAL_RELEASES.map((release) => (
            <li key={release.title}>
              <img src={release.src} alt={release.title} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
            </li>
          ))}
        </ul>
      </div>
      {/* One curved gallery. The rest of the page stays a clean grid. */}
      <div className="mt-10">
        <CurvedGallery />
      </div>
    </section>
  );
}

function Artists() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8 sm:py-12" aria-labelledby="artists-on-rhoze">
      <h2 id="artists-on-rhoze" className="text-[32px] font-medium tracking-tight sm:text-4xl">Artists on Rhoze</h2>
      <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3">
        {HOME_ARTISTS.map((artist) => (
          <li key={artist.name}>
            <Link to={artist.href} className="block overflow-hidden rounded-[22px] bg-white ring-1 ring-[#231F20]/8">
              <img src={artist.src} alt={artist.name} loading="lazy" className={`aspect-[4/5] w-full object-cover ${artist.position}`} />
              <p className="px-4 py-3 text-sm font-medium">{artist.name}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventBand() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-24">
      <div className="rounded-[28px] bg-[#231F20] px-6 py-10 text-white sm:px-10">
        <h2 className="text-[32px] font-medium tracking-tight sm:text-4xl">Q1 2027 Rhozeland event</h2>
        <p className="mt-3 max-w-xl text-base text-white/80">The date and venue will be posted when they are set.</p>
        {/* Keep the form on a light panel so the ink labels stay readable on the dark band. */}
        <div id="event-waitlist" className="mt-6 max-w-lg scroll-mt-24 rounded-[24px] bg-[#F4F6F7] p-4 text-[#231F20]">
          <WaitlistForm id="rhoze-event-email" compact />
        </div>
      </div>
    </section>
  );
}

function HomeFooter() {
  return (
    <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 pb-28 pt-4 text-sm text-[#231F20]/70 sm:px-8 sm:pb-12">
      <p>{PRODUCT_NAME} · Rhozeland</p>
      <div className="flex flex-wrap gap-4">
        <Link to="/pitch?view=grid" className="underline underline-offset-4">Projects</Link>
        <Link to="/auth" className="underline underline-offset-4">Sign in</Link>
        <LegalLinks always />
      </div>
    </footer>
  );
}

function StickyJoin() {
  return (
    <div className="fixed inset-x-4 bottom-4 z-30 md:hidden">
      <a href="#waitlist" data-liquid-glass="off" className="flex h-12 items-center justify-center rounded-full bg-[#FAE704] text-sm font-medium text-[#231F20] shadow-lg">
        Join the waitlist
      </a>
    </div>
  );
}

/** The sticky bar appears only after the hero form has scrolled away. It is not a popup. */
/** Hide the sticky bar while the demo is on screen. */
function useDemoInView() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const demo = document.getElementById("demo");
    if (!demo) return;
    const observer = new IntersectionObserver(([entry]) => setShow(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(demo);
    return () => observer.disconnect();
  }, []);
  return show;
}

function useStickyWaitlist() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const hero = document.getElementById("waitlist");
    const eventForm = document.getElementById("event-waitlist");
    if (!hero) return;
    let heroAway = false;
    let eventOnScreen = false;
    // Hide the bar once a waitlist form is already on screen.
    const sync = () => setShow(heroAway && !eventOnScreen);
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === hero) heroAway = !entry.isIntersecting;
        if (entry.target === eventForm) eventOnScreen = entry.isIntersecting;
      }
      sync();
    }, { threshold: 0.2 });
    observer.observe(hero);
    if (eventForm) observer.observe(eventForm);
    return () => observer.disconnect();
  }, []);
  return show;
}

export default OsHome;
