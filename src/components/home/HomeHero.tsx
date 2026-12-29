/**
 * Hero: large type, the event waitlist in the page, and layered Cozal media.
 * The cyan seated portrait leads. A studio still and the Holy Water cover sit behind it.
 */
import { Link } from "react-router-dom";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { HERO_MEDIA } from "@/components/home/home-media";

export function HomeHero() {
  return (
    <section className="mx-auto grid max-w-[1280px] items-center gap-10 px-5 pb-12 pt-4 sm:px-8 lg:grid-cols-[0.88fr_1.12fr] lg:gap-8 lg:pb-16 lg:pt-2">
      <div>
        <p className="text-sm font-medium text-[#231F20]/70">Rhoze, from Rhozeland</p>
        {/* Desktop 76/78 and phone 42/44 keep the headline large without pushing the demo off the first scroll. */}
        <h1 className="mt-5 max-w-xl font-display text-[42px] font-medium leading-[44px] tracking-[-0.02em] text-[#231F20] sm:text-7xl lg:text-[76px] lg:leading-[78px]">
          Back the artists<br className="sm:hidden" /> you love.
        </h1>
        <p className="mt-5 max-w-lg text-base leading-6 text-[#231F20]/80 sm:text-lg sm:leading-7">
          Fans back projects and follow updates. Brands can partner with artists and creators.
        </p>
        <div id="waitlist" className="mt-7 max-w-lg scroll-mt-24">
          <WaitlistForm id="rhoze-hero-email" />
        </div>
        <a href="#demo" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Try the demo</a>
      </div>
      <HeroMedia />
    </section>
  );
}

function HeroMedia() {
  return (
    <div className="relative mx-auto w-full max-w-[640px] pb-4 pt-8 lg:max-w-none lg:pb-4 lg:pl-6">
      {/* Studio still is a second plane, large enough to read as depth, not a sticker. */}
      <img
        src={HERO_MEDIA.studio}
        alt=""
        className="absolute left-0 top-16 hidden h-[62%] w-[48%] rotate-[-4deg] rounded-[24px] object-cover object-[82%_center] shadow-[0_28px_60px_-28px_rgba(35,31,32,0.5)] sm:block"
      />
      {/* Main still fills a 4:5 frame. The crop keeps Cozal's face clear of the caption. */}
      <div className="relative ml-auto w-full overflow-hidden rounded-[24px] bg-[#1ad4e0] shadow-[0_40px_90px_-36px_rgba(35,31,32,0.55)] sm:w-[76%]">
        <img
          src={HERO_MEDIA.main}
          alt="Cozal seated on a cyan floor, looking at the camera"
          className="aspect-[4/5] w-full object-cover object-[center_62%] sm:object-[center_58%]"
        />
        {/* Frosted caption is the project link, with enough off-white backing for ink text. */}
        <Link
          to="/pitch/cozal-live-run"
          className="absolute bottom-5 left-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/70 bg-[#F4F6F7]/90 px-3 py-1.5 text-sm font-medium text-[#231F20] shadow-sm backdrop-blur-[24px]"
        >
          Cozal: Live Run
          <span aria-hidden="true">→</span>
        </Link>
      </div>
      <img
        src={HERO_MEDIA.cover}
        alt="Holy Water cover"
        className="absolute right-0 top-0 w-[30%] rounded-[12px] object-cover shadow-[0_18px_40px_-18px_rgba(35,31,32,0.5)] ring-4 ring-[#F4F6F7] sm:w-[24%]"
      />
    </div>
  );
}
