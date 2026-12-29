/**
 * Three-image curved gallery. Drag, swipe, arrows, or arrow keys.
 * The centre card stays flat and sharp. Neighbours recede with a gap.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type PointerEvent, type RefObject } from "react";
import { COZAL_GALLERY } from "@/components/home/home-media";

export function CurvedGallery() {
  // Open on the standing portrait, not a close-up.
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const move = useCallback((delta: number) => {
    setActive((current) => (current + delta + COZAL_GALLERY.length) % COZAL_GALLERY.length);
  }, []);
  useGalleryAutoplay(root, paused, move);

  return (
    <div ref={root} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <GalleryStage
        active={active}
        startX={startX}
        onPause={() => setPaused(true)}
        onMove={move}
      />
      <GalleryControls active={active} onMove={move} />
    </div>
  );
}

/** Slow drift while the gallery is on screen. Reduced motion leaves it still. */
function useGalleryAutoplay(root: RefObject<HTMLDivElement | null>, paused: boolean, move: (delta: number) => void) {
  useEffect(() => {
    if (galleryHeld(paused)) return;
    const node = root.current;
    if (!node) return;
    return watchGallery(node, move);
  }, [paused, move, root]);
}

function galleryHeld(paused: boolean) {
  return paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function watchGallery(node: HTMLDivElement, move: (delta: number) => void) {
  let visible = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }, { threshold: 0.4 });
  observer.observe(node);
  const timer = window.setInterval(() => {
    if (visible) move(1);
  }, 4500);
  return () => {
    observer.disconnect();
    window.clearInterval(timer);
  };
}

function GalleryStage({
  active, startX, onPause, onMove,
}: {
  active: number;
  startX: MutableRefObject<number | null>;
  onPause: () => void;
  onMove: (delta: number) => void;
}) {
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    onPause();
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const step = swipeStep(startX.current, event.clientX);
    startX.current = null;
    if (step) onMove(step);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = arrowStep(event.key);
    if (!step) return;
    event.preventDefault();
    onMove(step);
  };
  return (
    <div
      className="relative mx-auto flex h-[400px] items-center justify-center overflow-hidden sm:h-[480px]"
      style={{ perspective: "1200px" }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="Cozal photos"
    >
      {COZAL_GALLERY.map((item, index) => (
        <GalleryCard key={item.src} item={item} offset={cardOffset(index, active, COZAL_GALLERY.length)} />
      ))}
    </div>
  );
}

function swipeStep(start: number | null, end: number) {
  if (start == null) return 0;
  const delta = end - start;
  if (delta > 40) return -1;
  if (delta < -40) return 1;
  return 0;
}

function arrowStep(key: string) {
  if (key === "ArrowLeft") return -1;
  if (key === "ArrowRight") return 1;
  return 0;
}

function GalleryControls({ active, onMove }: { active: number; onMove: (delta: number) => void }) {
  return (
    // Caption and arrows stay within 24px of the image.
    <div className="mt-4 flex items-center justify-center gap-3">
      <button type="button" onClick={() => onMove(-1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#231F20]/15 bg-white text-lg text-[#231F20]" aria-label="Previous photo">‹</button>
      <p className="min-w-[10rem] text-center text-sm font-medium leading-5 text-[#231F20]">{COZAL_GALLERY[active].caption}</p>
      <button type="button" onClick={() => onMove(1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#231F20]/15 bg-white text-lg text-[#231F20]" aria-label="Next photo">›</button>
    </div>
  );
}

function cardOffset(index: number, active: number, length: number): number {
  let offset = index - active;
  if (offset > length / 2) offset -= length;
  if (offset < -length / 2) offset += length;
  return offset;
}

function GalleryCard({ item, offset }: { item: (typeof COZAL_GALLERY)[number]; offset: number }) {
  const pose = cardPose(offset);
  return (
    <figure
      aria-hidden={offset !== 0}
      className={`absolute h-[340px] w-[230px] overflow-hidden rounded-[24px] bg-white shadow-[0_18px_40px_-24px_rgba(35,31,32,0.45)] sm:h-[420px] sm:w-[280px] ${pose.motion}`}
      style={{
        // A wider step leaves a gap before each receding neighbour.
        transform: pose.transform,
        zIndex: 10 - Math.abs(offset),
        opacity: pose.opacity,
        pointerEvents: pose.pointerEvents,
      }}
    >
      <img src={item.src} alt={cardAlt(offset, item.caption)} loading="lazy" className="h-full w-full object-cover object-top" />
    </figure>
  );
}

function cardPose(offset: number) {
  const hidden = Math.abs(offset) > 1;
  const scale = offset === 0 ? 1 : 0.88;
  return {
    motion: galleryMotionClass(),
    transform: `translateX(${offset * 78}%) rotateY(${offset * -18}deg) scale(${scale})`,
    opacity: hidden ? 0 : 1,
    pointerEvents: hidden ? "none" as const : "auto" as const,
  };
}

function galleryMotionClass() {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "";
  return "transition-transform duration-300";
}

function cardAlt(offset: number, caption: string) {
  if (offset === 0) return caption;
  return "";
}
