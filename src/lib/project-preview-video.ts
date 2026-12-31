import { houseMedia, RHOZELAND_PITCH_ID, COZAL_PITCH_ID, COZAL_MEDIA, FUS_PITCH_ID, SERVER_PITCH_ID } from "@/lib/pitch-demos";

/** Use the project's own published clip, never an unrelated fallback video. */
export function projectPreviewVideo(id: string): string | null {
  if (id === RHOZELAND_PITCH_ID) return "/projects/rhozeland/house/loop-runners-club-16x9.mp4";
  if (id === COZAL_PITCH_ID) return COZAL_MEDIA.find((item) => item.kind === "video")?.url ?? null;
  // These clips cannot fill the 16:9 card without bars or a cut-off face. The still stays.
  if (id === FUS_PITCH_ID || id === SERVER_PITCH_ID) return null;
  return houseMedia(id).find((item) => item.kind === "video")?.url ?? null;
}