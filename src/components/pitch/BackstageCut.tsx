/**
 * Cozal Backstage cut. A paid Backstage or Producer Circle pledge opens the film.
 * Front Row alone stays locked. Everyone else sees a preview and a Back to unlock button.
 */
import { Button } from "@/components/ui/button";

const PREVIEW = "/projects/cozal/run/studio-session.jpg";
const CUT = "/projects/cozal/run/loop-holy-water-video.mp4";

export function BackstageCut({
  unlocked,
  onBack,
}: {
  unlocked: boolean;
  onBack: () => void;
}) {
  return (
    // Sit on a glass card so the heading stays readable over the mesh, same as the goal bar.
    <section className="relative z-10 mt-16 rounded-[28px] bg-white/75 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Backstage</p>
      <h2 className="mt-3 font-display text-3xl">Behind the scenes</h2>
      {unlocked ? <OpenCut /> : <LockedCut onBack={onBack} />}
    </section>
  );
}

function OpenCut() {
  return (
    <div className="mt-5 overflow-hidden rounded-[28px] bg-[#231F20]">
      <video src={CUT} poster={PREVIEW} controls playsInline className="aspect-video w-full object-cover" />
      <p className="px-5 py-4 text-sm font-light text-white/80">Your Backer Pass opened this cut from the live sessions.</p>
    </div>
  );
}

function LockedCut({ onBack }: { onBack: () => void }) {
  return (
    <div className="relative mt-5 overflow-hidden rounded-[28px] bg-[#231F20]">
      <img src={PREVIEW} alt="" className="aspect-video w-full object-cover opacity-40" />
      <div className="absolute inset-0 grid place-items-center p-6 text-center">
        <div>
          <p className="text-sm font-light text-white/80">Backstage opens this cut. Front Row does not.</p>
          {/* Call with no amount so the click event is not treated as a CAD figure. */}
          <Button type="button" className="mt-4 h-12 rounded-full px-6" onClick={() => onBack()}>Back to unlock</Button>
        </div>
      </div>
    </div>
  );
}
