/**
 * Cinematic hero. A montage of real Rhozeland work fills the stage.
 * Headline and waitlist sit beside it so the lead clip stays wide and readable.
 * Explore Rhoze lets a guest skip the landing page and browse the app.
 */
import { Link } from "react-router-dom";
import { HeroMontage } from "@/components/home/HeroMontage";
import { RzWaitlist } from "@/components/rz/RzWaitlist";

export function HomeHero({ onDemo }: { onDemo: () => void }) {
  return (
    <section className="hero hero-film" id="waitlist">
      {/* Copy sits beside the reel on desktop so the wide lead clip is not covered. */}
      <div className="wrap hero-grid">
        <div className="hero-core hero-panel">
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
          <div className="hero-actions l" style={{ ["--i" as string]: 6 }}>
            <Link className="btn btn-ink" to="/pitch?view=grid">Explore Rhoze</Link>
            <a className="quiet hero-try" href="#demo" onClick={(e) => { e.preventDefault(); onDemo(); }}>
              Try the demo <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
        <HeroMontage />
      </div>
    </section>
  );
}
