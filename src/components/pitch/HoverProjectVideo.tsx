import { useEffect, useRef, useState } from "react";

/** Only loads the clip when the card is hovered or keyboard-focused. */
export function HoverProjectVideo({ src, active, className }: { src: string; active: boolean; className: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (active) setLoaded(true);
  }, [active]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (active) {
      element.muted = true;
      void element.play().catch(() => setPlaying(false));
    } else {
      element.pause();
      element.currentTime = 0;
      setPlaying(false);
    }
    return () => element.pause();
  }, [active, loaded]);
  if (!loaded) return null;
  // Hover clips cover the card. The still stays underneath until the clip is actually playing.
  return <video ref={video} src={src} muted loop playsInline preload="none" aria-hidden="true" onPlaying={() => setPlaying(true)} onError={() => setPlaying(false)} className={`${className} object-cover pointer-events-none absolute inset-0 transition-opacity duration-200 ${active && playing ? "opacity-100" : "opacity-0"}`} />;
}
