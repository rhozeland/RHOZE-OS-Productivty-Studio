/**
 * Square album covers carry titles at the edges.
 * A non-square crop cuts those titles, so those files keep the whole square.
 */
const TITLED_COVER = /holy-water(?:-art|-cover)?\.jpg|lisa\.jpg|cozal-lisa-cover|angels-in-the-snow|greatest-gift/;

/** True when the picture is square cover art with a title that a crop would cut. */
export function isTitledCover(src: string | null | undefined): boolean {
  return !!src && TITLED_COVER.test(src);
}

/** Titled covers keep a square slot. Other pictures keep the caller’s wider frame. */
export function coverSlot(src: string, wide: string): string {
  return isTitledCover(src) ? "aspect-square" : wide;
}
