/**
 * One curved gallery. Drag, swipe, or use the arrows. The centre card stays sharp.
 * A slow drift runs only while the gallery is on screen, and stops for reduced motion.
 */
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { COZAL_GALLERY } from "@/components/home/home-media";

export function CurvedGallery() {
  // Open on the standing portrait, not a close-up.
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const move = (delta: number) => {
    setActive((current) => (current + delta + COZAL_GALLERY.length) % COZAL_GALLERY.length);
  };

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || paused) return;
    const node = root.current;
    if (!node) return;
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
  }, [paused]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    setPaused(true);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (startX.current == null) return;
    const delta = event.clientX - startX.current;
    startX.current = null;
    if (delta > 40) move(-1);
    if (delta < -40) move(1);
  };

  return (
    <div ref={root} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div
        className="relative mx-auto flex h-[440px] items-center justify-center overflow-hidden sm:h-[520px]"
        style={{ perspective: "1200px" }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        role="region"
        aria-roledescription="carousel"
        aria-label="Cozal photos"
      >
        {COZAL_GALLERY.map((item, index) => (
          <GalleryCard key={item.src} item={item} offset={cardOffset(index, active, COZAL_GALLERY.length)} />
        ))}
      </div>
      <div className="mt-4 flex items-center justify-center gap-3">
        <button type="button" onClick={() => move(-1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#231F20]/15 bg-white text-lg text-[#231F20]" aria-label="Previous photo">‹</button>
        <p className="min-w-[10rem] text-center text-sm font-medium text-[#231F20]">{COZAL_GALLERY[active].caption}</p>
        <button type="button" onClick={() => move(1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#231F20]/15 bg-white text-lg text-[#231F20]" aria-label="Next photo">›</button>
      </div>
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
  const hidden = Math.abs(offset) > 2;
  const scale = offset === 0 ? 1 : 0.86;
  return (
    <figure
      aria-hidden={offset !== 0}
      className="absolute h-[360px] w-[240px] overflow-hidden rounded-[24px] bg-white shadow-[0_18px_40px_-24px_rgba(35,31,32,0.45)] transition-transform duration-500 sm:h-[460px] sm:w-[300px]"
      style={{
        transform: `translateX(${offset * 62}%) rotateY(${offset * -32}deg) scale(${scale})`,
        zIndex: 10 - Math.abs(offset),
        opacity: hidden ? 0 : 1,
        pointerEvents: hidden ? "none" : "auto",
      }}
    >
      <img src={item.src} alt={offset === 0 ? item.caption : ""} loading="lazy" className="h-full w-full object-cover object-top" />
    </figure>
  );
}
