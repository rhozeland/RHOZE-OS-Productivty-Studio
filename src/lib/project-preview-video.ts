import { houseMedia, RHOZELAND_PITCH_ID, COZAL_PITCH_ID, COZAL_MEDIA } from "@/lib/pitch-demos";

/** Use the project's own published clip, never an unrelated fallback video. */
export function projectPreviewVideo(id: string): string | null {
  if (id === RHOZELAND_PITCH_ID) return "/projects/rhozeland/house/loop-runners-club-16x9.mp4";
  if (id === COZAL_PITCH_ID) return COZAL_MEDIA.find((item) => item.kind === "video")?.url ?? null;
  return houseMedia(id).find((item) => item.kind === "video")?.url ?? null;
}