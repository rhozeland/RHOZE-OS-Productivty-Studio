/**
 * Montage of real Rhozeland work on the hero stage.
 * Clips crossfade. Pause and reduced motion keep a still poster.
 * The headline stays still beside the footage.
 */
import { useEffect, useRef, useState } from "react";
import { HERO_CLIPS } from "@/components/home/home-media";

/** A still slide, or reduced motion, keeps the poster and skips the video tag. */
function clipPlaysVideo(still: boolean, reduce: boolean) {
  return !still && !reduce;
}

export function HeroMontage() {
  const [index, setIndex] = useState(0);
  const [reduce, setReduce] = useState(false);
  const [paused, setPaused] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reduce || paused) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_CLIPS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [reduce, paused]);

  useEffect(() => {
    videos.current.forEach((video, i) => {
      if (!video) return;
      if (reduce || paused) {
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
  }, [index, reduce, paused]);

  const current = HERO_CLIPS[index];
  const still = reduce || paused;

  return (
    <div className="hero-montage">
      {HERO_CLIPS.map((clip, i) => (
        <div
          key={clip.src}
          className={`hero-montage-slide${i === index ? " on" : ""}`}
          style={{ ["--crop-desk" as string]: clip.cropDesk, ["--crop-phone" as string]: clip.cropPhone }}
        >
          <img src={clip.poster} alt="" />
          {/* A still slide has no video. The rapper frame is a photo, not a loop. */}
          {clipPlaysVideo(clip.still, reduce) && (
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
      {!reduce && (
        <button className="hero-montage-pause" type="button" onClick={() => setPaused((value) => !value)}>
          {still ? "Play" : "Pause"}
        </button>
      )}
    </div>
  );
}
