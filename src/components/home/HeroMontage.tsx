/**
 * Full-bleed montage of live shows, events and artists on set.
 * Clips crossfade. Reduced motion keeps the poster still.
 */
import { useEffect, useRef, useState } from "react";
import { HERO_CLIPS } from "@/components/home/home-media";

export function HeroMontage() {
  const [index, setIndex] = useState(0);
  const [reduce, setReduce] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reduce) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_CLIPS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [reduce]);

  useEffect(() => {
    videos.current.forEach((video, i) => {
      if (!video) return;
      if (reduce) {
        video.pause();
        return;
      }
      if (i === index) {
        video.currentTime = 0;
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    });
  }, [index, reduce]);

  const current = HERO_CLIPS[index];

  return (
    <div className="hero-montage" aria-hidden="true">
      {HERO_CLIPS.map((clip, i) => (
        <div key={clip.src} className={`hero-montage-slide${i === index ? " on" : ""}`}>
          <img src={clip.poster} alt="" />
          {!reduce && (
            <video
              ref={(node) => { videos.current[i] = node; }}
              src={clip.src}
              poster={clip.poster}
              muted
              playsInline
              loop
              preload={i === 0 ? "auto" : "metadata"}
            />
          )}
        </div>
      ))}
      <div className="hero-montage-scrim" />
      <p className="hero-montage-cap chip glass">{current.caption}</p>
    </div>
  );
}
