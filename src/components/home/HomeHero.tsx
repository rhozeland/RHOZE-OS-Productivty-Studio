/**
 * Rhoze hero from the prototype. The full-length blue portrait keeps headroom
 * so Cozal's head stays in frame. Lucky Charm and the recording-room still overlap.
 */
import { Link } from "react-router-dom";
import { RzWaitlist } from "@/components/rz/RzWaitlist";
import { HERO_MEDIA } from "@/components/home/home-media";

export function HomeHero({ onDemo }: { onDemo: () => void }) {
  return (
    <section className="hero" id="waitlist">
      <div className="wrap hero-grid">
        <div className="hero-core">
          <p className="eyebrow l" style={{ ["--i" as string]: 0 }}>Rhoze, from Rhozeland</p>
          <h1 className="display hero-title">
            <span className="line l" style={{ ["--i" as string]: 1 }}>Back the</span>
            <span className="line l" style={{ ["--i" as string]: 2 }}>artists you</span>
            <span className="line l" style={{ ["--i" as string]: 3 }}>love.</span>
          </h1>
          <p className="hero-sub l" style={{ ["--i" as string]: 4 }}>Fans and brands back a project, pick a reward, and follow the work as it happens.</p>
          <div className="l" style={{ ["--i" as string]: 5 }}>
            <RzWaitlist id="e1" />
          </div>
          <a className="quiet hero-try l" style={{ ["--i" as string]: 6 }} href="#demo" onClick={(e) => { e.preventDefault(); onDemo(); }}>
            Try the demo <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="hero-stage">
          <figure className="stage-main lm" style={{ ["--i" as string]: 2 }}>
            <div className="media">
              <img src={HERO_MEDIA.main} alt="Cozal, full-length portrait in a patterned shirt on blue" />
            </div>
          </figure>
          <figure className="stage-card stage-card-a lm" style={{ ["--i" as string]: 4 }}>
            <div className="media"><img src={HERO_MEDIA.lucky} alt="Lucky Charm by Carina, group in pink coats on a Toronto rooftop" /></div>
            <figcaption className="chip glass">Lucky Charm · Carina</figcaption>
          </figure>
          <figure className="stage-card stage-card-b lm" style={{ ["--i" as string]: 5 }}>
            <div className="media"><img src={HERO_MEDIA.room} alt="Cozal in the recording room with a producer" /></div>
          </figure>
          <Link className="stage-label chip glass lm" style={{ ["--i" as string]: 6 }} to="/pitch/cozal-live-run">
            <span className="dot" />Cozal: Live Run <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
