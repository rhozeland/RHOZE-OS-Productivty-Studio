/**
 * Hero: a plain headline, the waitlist in the page, and Cozal footage.
 * Fans can still open Cozal or Projects in one click.
 */
import { useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { HOME_LOOP } from "@/components/home/home-media";

export function HomeHero() {
  return (
    <section className="mx-auto grid max-w-[1280px] items-center gap-8 px-5 pb-12 pt-4 sm:px-8 lg:min-h-[calc(100vh-72px)] lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:pb-20 lg:pt-8">
      <div>
        <p className="text-sm font-medium text-[#231F20]/70">Rhoze, from Rhozeland</p>
        <h1 className="mt-4 max-w-xl text-[40px] font-medium leading-[1.02] tracking-tight text-[#231F20] sm:text-6xl lg:text-[72px]">
          Back the artists you love.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-relaxed text-[#231F20]/80 sm:text-lg">
          Fans and brands back a project, pick a reward, and follow the work as it happens.
        </p>
        <div id="waitlist" className="mt-8 max-w-lg scroll-mt-24">
          <WaitlistForm id="rhoze-hero-email" />
        </div>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
          <Link to="/pitch/cozal-live-run" className="underline underline-offset-4">Open Cozal: Live Run</Link>
          <Link to="/pitch?view=grid" className="underline underline-offset-4">See projects</Link>
          <a href="#demo" className="underline underline-offset-4">Try the demo</a>
        </div>
      </div>
      <HeroMedia />
    </section>
  );
}

function HeroMedia() {
  const reduceMotion = useReducedMotion();
  return (
    <div className="relative mx-auto w-full max-w-[520px] lg:max-w-none">
      <div className="overflow-hidden rounded-[28px] bg-[#231F20] shadow-[0_24px_60px_-28px_rgba(35,31,32,0.45)]">
        {/* Muted loop. Reduced motion keeps the poster still. */}
        <video
          className="aspect-[5/4] w-full object-cover object-[center_28%] sm:aspect-[4/5]"
          autoPlay={!reduceMotion}
          muted
          loop
          playsInline
          preload="metadata"
          poster={HOME_LOOP.poster}
        >
          <source src={HOME_LOOP.src} type="video/mp4" />
        </video>
      </div>
      {/* Frosted chip names the project without covering the face. */}
      <p className="absolute bottom-4 left-4 rounded-full border border-white/50 bg-white/75 px-3 py-1.5 text-sm font-medium text-[#231F20] backdrop-blur-xl">
        Cozal: Live Run
      </p>
    </div>
  );
}
