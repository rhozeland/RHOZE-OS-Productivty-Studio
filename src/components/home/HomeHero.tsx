/**
 * Hero: large type, the waitlist in the page, and layered Cozal media.
 * The cyan seated portrait leads. A studio still and the Holy Water cover sit behind it.
 */
import { Link } from "react-router-dom";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { HERO_MEDIA } from "@/components/home/home-media";

export function HomeHero() {
  return (
    <section className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 pb-16 pt-4 sm:px-8 lg:min-h-[calc(100vh-72px)] lg:grid-cols-[0.88fr_1.12fr] lg:gap-8 lg:pb-20 lg:pt-4">
      <div>
        <p className="text-sm font-medium text-[#231F20]/70">Rhoze, from Rhozeland</p>
        {/* Display size stays large so the first screen reads as a poster, not a form page. */}
        <h1 className="mt-5 max-w-xl font-display text-[48px] font-medium leading-[0.92] tracking-[-0.045em] text-[#231F20] sm:text-7xl lg:text-[92px]">
          Back the artists you love.
        </h1>
        <p className="mt-6 max-w-lg text-base leading-relaxed text-[#231F20]/80 sm:text-lg">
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
  return (
    <div className="relative mx-auto w-full max-w-[640px] pb-6 pt-10 lg:max-w-none lg:pb-8 lg:pl-6">
      {/* Studio still is a second plane, large enough to read as depth, not a sticker. */}
      <img
        src={HERO_MEDIA.studio}
        alt=""
        className="absolute left-0 top-20 hidden h-[62%] w-[48%] rotate-[-4deg] rounded-[28px] object-cover object-[82%_center] shadow-[0_28px_60px_-28px_rgba(35,31,32,0.5)] sm:block"
      />
      {/* Main still fills the frame. The crop keeps the seated figure and the cyan field. */}
      <div className="relative ml-auto w-full overflow-hidden rounded-[32px] bg-[#1ad4e0] shadow-[0_40px_90px_-36px_rgba(35,31,32,0.55)] sm:w-[76%]">
        <img
          src={HERO_MEDIA.main}
          alt="Cozal seated on a cyan floor, looking at the camera"
          className="aspect-[4/5] w-full object-cover object-[center_72%] sm:object-[center_78%]"
        />
        {/* Frosted chip sits on the photo, the way the glass refs sit on a still. */}
        <p className="absolute bottom-5 left-5 rounded-full border border-white/60 bg-white/85 px-3 py-1.5 text-sm font-medium text-[#231F20] shadow-sm backdrop-blur-xl">
          Cozal: Live Run
        </p>
      </div>
      <img
        src={HERO_MEDIA.cover}
        alt="Holy Water cover"
        className="absolute right-0 top-0 w-[30%] rounded-[18px] object-cover shadow-[0_18px_40px_-18px_rgba(35,31,32,0.5)] ring-4 ring-[#F4F6F7] sm:w-[24%]"
      />
    </div>
  );
}
