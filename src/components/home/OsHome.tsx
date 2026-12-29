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
import { CLOSE_PORTRAIT, COZAL_RELEASES, HOME_ARTISTS } from "@/components/home/home-media";

const OsHome = () => {
  const { user } = useAuth();
  const showSticky = useStickyWaitlist();
  const demoInView = useSectionInView("demo");
  const artistsInView = useSectionInView("artists-on-rhoze");

  return (
    <div className="bg-[#F4F6F7] text-[#231F20]">
      <HomeNav signedIn={!!user} />
      <HomeHero />
      <HomeDemo />
      <Flagship />
      <Artists />
      <EventBand />
      <HomeFooter />
      {/* The sticky join bar stays off the demo and the artist cards so it cannot cover them. */}
      {showSticky && !demoInView && !artistsInView && !user && <StickyJoin />}
    </div>
  );
};

function Flagship() {
  return (
    <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-24" aria-labelledby="cozal-flagship">
      <div className="grid items-end gap-8 lg:grid-cols-[0.78fr_1.22fr]">
        <div>
          <p className="text-sm font-medium text-[#231F20]/70">Open now</p>
          <h2 id="cozal-flagship" className="mt-3 font-display text-[44px] font-medium tracking-tight sm:text-6xl lg:text-[68px]">Cozal: Live Run</h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#231F20]/80 sm:text-lg">
            Cozal is taking the music from Holy Water and Sefra into a live run, filmed with the same team.
          </p>
          <Link to="/pitch/cozal-live-run" data-liquid-glass="off" className="mt-6 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
            Open Cozal: Live Run
          </Link>
        </div>
        {/* The gallery is the project. The records sit under it so they read as the same work. */}
        <CurvedGallery />
      </div>
      <div className="mt-10">
        <p className="text-sm font-medium text-[#231F20]/70">The records behind the Live Run</p>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {COZAL_RELEASES.map((release) => (
            <li key={release.title}>
              <img src={release.src} alt={release.title} loading="lazy" className="aspect-square w-full rounded-[20px] object-cover shadow-[0_16px_36px_-24px_rgba(35,31,32,0.4)]" />
              <p className="mt-2 text-sm font-medium leading-snug text-[#231F20]">{release.title}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Artists() {
  return (
    <section id="artists-on-rhoze" className="mx-auto max-w-[1280px] scroll-mt-24 px-5 py-8 sm:px-8 sm:py-12" aria-labelledby="artists-heading">
      <h2 id="artists-heading" className="font-display text-[32px] font-medium tracking-tight sm:text-4xl">Artists on Rhoze</h2>
      <p className="mt-3 max-w-xl text-base text-[#231F20]/80">Open a project that is already on Rhoze.</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {HOME_ARTISTS.map((artist) => (
          <li key={artist.name}>
            <Link to={artist.href} className="block overflow-hidden rounded-[28px] bg-white shadow-[0_18px_40px_-28px_rgba(35,31,32,0.35)]">
              <img src={artist.src} alt={artist.name} loading="lazy" className={`aspect-[4/5] w-full object-cover ${artist.position}`} />
              <div className="flex items-baseline justify-between gap-3 px-5 py-4">
                <p className="text-lg font-medium">{artist.name}</p>
                <p className="text-sm text-[#231F20]/70">{artist.detail}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventBand() {
  return (
    <section id="event-waitlist" className="mt-8 scroll-mt-24 bg-[#231F20] text-white">
      <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
        {/* The studio still makes the close feel like the same photographic page. */}
        <img
          src={CLOSE_PORTRAIT}
          alt="Cozal recording in the studio"
          className="aspect-[4/5] w-full rounded-[32px] object-cover object-[82%_center] shadow-[0_30px_70px_-28px_rgba(0,0,0,0.55)] lg:aspect-[5/6]"
        />
        <div>
          <p className="text-sm font-medium text-white/70">Q1 2027</p>
          <h2 className="mt-4 max-w-xl font-display text-[44px] font-medium leading-[1.02] tracking-tight sm:text-6xl lg:text-[68px]">Join the Rhozeland event list.</h2>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-white/80 sm:text-lg">
            Leave an email and we will write when the Q1 2027 Rhozeland event is announced.
          </p>
          {/* The form sits on a light panel so the ink labels stay readable on the dark band. */}
          <div className="mt-8 max-w-lg rounded-[28px] bg-[#F4F6F7] p-5 text-[#231F20] sm:p-7">
            <p className="text-sm font-medium text-[#231F20]/70">Waitlist</p>
            <p className="mt-2 text-2xl font-medium tracking-tight">Be first in.</p>
            <div className="mt-5">
              <WaitlistForm id="rhoze-event-email" compact />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HomeFooter() {
  return (
    <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 pb-28 pt-8 text-sm text-[#231F20]/70 sm:px-8 sm:pb-12">
      <p className="flex items-center gap-2">
        <img src="/home/rhoze-mark.png" alt="" className="h-6 w-6 rounded-md object-cover" />
        {PRODUCT_NAME} · Rhozeland
      </p>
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

/** Hide the sticky bar while a named section is on screen. */
function useSectionInView(id: string) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const node = document.getElementById(id);
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setShow(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [id]);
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
