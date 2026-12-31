import { isTitledCover } from "@/lib/cover-fill";

/**
 * Fills a media frame with no empty bars.
 * Titled square covers sit whole on a blurred copy of the same picture.
 * Photos still cover the frame, with the caller’s face-safe position.
 */
export function CoverFill({
  src,
  alt = "",
  position = "object-center",
  frameClass = "",
}: {
  src: string;
  alt?: string;
  position?: string;
  frameClass?: string;
}) {
  const titled = isTitledCover(src);
  // absolute inset-0 must win. A relative root collapses, because the pictures inside are also absolute.
  const placed = /(?:^|\s)absolute(?:\s|$)/.test(frameClass);
  return (
    <span className={`${placed ? "" : "relative"} isolate block overflow-hidden ${frameClass}`}>
      {titled && (
        // Same picture, blurred, fills the leftover frame. No black bars.
        // scale-110 makes its own stacking layer, so it stays behind the sharp cover.
        <img src={src} alt="" aria-hidden="true" className="absolute inset-0 z-0 h-full w-full scale-110 object-cover blur-2xl" />
      )}
      <img
        src={src}
        alt={alt}
        // z-10 keeps the full title above the scaled blur. Without it the blur crops the letters.
        className={`absolute inset-0 z-10 h-full w-full ${titled ? "object-contain" : `object-cover ${position}`}`}
      />
    </span>
  );
}
