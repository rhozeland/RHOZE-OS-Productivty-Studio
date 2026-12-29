/**
 * Home is the prototype page: hero, demo, flagship, who it is for, artists, event.
 * The phone sticky waitlist hides over the demo and adds padding so it cannot cover content.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PRODUCT_NAME } from "@/lib/product-name";
import { HomeDemo } from "@/components/home/HomeDemo";
import { HomeHero } from "@/components/home/HomeHero";
import { ARTIST_RAIL, COZAL_GALLERY, COZAL_RELEASES, EVENT_STILL, HERO_MEDIA, WHO_CARDS } from "@/components/home/home-media";
import { RzApp } from "@/components/rz/RzApp";
import { RzNav } from "@/components/rz/RzNav";
import { RzRail } from "@/components/rz/RzRail";
import { RzWaitlist } from "@/components/rz/RzWaitlist";

const OsHome = () => {
  const { user } = useAuth();
  const sticky = useStickyJoin();

  const openDemo = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dest = document.querySelector(".app-media");
    const slot = document.querySelector(".stage-main .media");
    const go = () => dest?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    if (reduce || !slot || !dest) { go(); return; }
    // Fly the hero portrait to the demo image, then fade it out.
    const s = slot.getBoundingClientRect();
    const fly = document.createElement("div");
    fly.className = "fly";
    fly.innerHTML = `<img src="${HERO_MEDIA.main}" alt="">`;
    Object.assign(fly.style, { position: "fixed", zIndex: "90", overflow: "hidden", pointerEvents: "none", left: `${s.left}px`, top: `${s.top}px`, width: `${s.width}px`, height: `${s.height}px`, borderRadius: "32px" });
    document.body.appendChild(fly);
    go();
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / 620);
      const k = 1 - Math.pow(1 - t, 4);
      const d = dest.getBoundingClientRect();
      fly.style.left = `${s.left + (d.left - s.left) * k}px`;
      fly.style.top = `${s.top + (d.top - s.top) * k}px`;
      fly.style.width = `${s.width + (d.width - s.width) * k}px`;
      fly.style.height = `${s.height + (d.height - s.height) * k}px`;
      if (t < 1) requestAnimationFrame(frame);
      else { fly.style.transition = "opacity 200ms"; fly.style.opacity = "0"; setTimeout(() => fly.remove(), 220); }
    };
    requestAnimationFrame(frame);
  };

  return (
    <RzApp padSticky={sticky}>
      <RzNav signedIn={!!user} />
      <main>
        <HomeHero onDemo={openDemo} />
        <HomeDemo />
        <Flagship />
        <Who />
        <Artists />
        <EventBand />
      </main>
      <HomeFooter />
      {sticky && !user && (
        <div className="sticky-join show" aria-hidden="false">
          <a className="btn btn-primary" href="#waitlist">Join the waitlist</a>
        </div>
      )}
    </RzApp>
  );
};

function Flagship() {
  return (
    <section className="flag" id="live-run">
      <div className="wrap flag-grid">
        <div className="flag-copy r">
          <p className="eyebrow">Flagship project</p>
          <h2 className="h2">Cozal: Live Run</h2>
          <p className="muted">Cozal is taking the songs live. Follow the rehearsals and see how the team behind Sefra and Holy Water captures the set.</p>
          <p className="label muted flag-k">Releases</p>
          <div className="releases">
            {COZAL_RELEASES.map((release) => (
              <figure key={release.title}><img src={release.src} alt={`${release.title} cover art`} /><figcaption className="small">{release.title}</figcaption></figure>
            ))}
          </div>
          <Link className="btn btn-ink" to="/pitch/cozal-live-run">View project</Link>
        </div>
        <div className="r" style={{ ["--i" as string]: 1 }}>
          <RzRail items={[...COZAL_GALLERY]} label="Cozal gallery, use arrow keys" />
        </div>
      </div>
    </section>
  );
}

function Who() {
  return (
    <section className="who">
      <div className="wrap">
        <h2 className="h2 r">Who it’s for</h2>
        <div className="who-grid">
          {WHO_CARDS.map((card, i) => (
            <a key={card.role} className={`who-card r${card.role === "brand" ? " who-mid" : ""}`} style={{ ["--i" as string]: i }} href="#demo">
              <div className="media"><img src={card.src} alt={card.alt} /></div>
              <h3 className="h3">{card.title}</h3>
              <p className="muted">{card.body}</p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function Artists() {
  return (
    <section className="artists" id="projects">
      <div className="wrap"><h2 className="h2 r">Artists and projects</h2></div>
      <div className="r" style={{ ["--i" as string]: 1 }}>
        <RzRail items={[...ARTIST_RAIL]} label="Artists on Rhoze, use arrow keys" wide />
      </div>
    </section>
  );
}

function EventBand() {
  return (
    <section className="event" id="event">
      <div className="wrap">
        <div className="event-band r">
          <div className="event-media media"><img src={EVENT_STILL} alt="Guests at a Rhozeland community night" /></div>
          <div className="event-copy">
            <p className="eyebrow eyebrow-inv">Q1 2027</p>
            <h2 className="h2">Meet us at the Rhozeland event.</h2>
            <p className="event-sub">We’ll share the date and venue once confirmed.</p>
            <RzWaitlist id="e3" note={false} />
          </div>
        </div>
      </div>
    </section>
  );
}

function HomeFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <Link className="brand" to="/home"><img src="/rz/rhoze-mark.png" alt="" /><span>{PRODUCT_NAME}</span></Link>
        <div className="links">
          <a href="#demo">Try the demo</a>
          <Link to="/pitch?view=grid">Projects</Link>
          <Link to="/auth">Sign in</Link>
          <a href="https://rhozeland.com">Rhozeland</a>
          <LegalLinks always className="small muted" />
        </div>
      </div>
    </footer>
  );
}

/** Show the phone bar only after the hero form leaves, and never over the demo. */
function useStickyJoin() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const update = () => {
      if (window.innerWidth > 900) { setShow(false); return; }
      const hero = document.getElementById("waitlist");
      const demo = document.getElementById("demo");
      if (!hero || !demo) return;
      const hf = hero.getBoundingClientRect();
      const dm = demo.getBoundingClientRect();
      const inDemo = dm.top < window.innerHeight * 0.6 && dm.bottom > window.innerHeight * 0.4;
      setShow(hf.bottom < 64 && !inDemo);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return show;
}

export default OsHome;
