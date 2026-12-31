/**
 * Track record and real media for a house pitch.
 * Numbers come from the brief. Empty sections stay hidden.
 */
import { houseMedia, housePlay, houseTrack } from "@/lib/pitch-demos";

export function HouseProof({ pitchId }: { pitchId: string }) {
  const track = houseTrack(pitchId);
  const media = houseMedia(pitchId);
  const play = housePlay(pitchId);
  if (!hasProof(track.length, media.length, play)) return null;
  return (
    <div className="mt-6 space-y-6">
      {play ? (
        <p>
          <a className="text-sm font-medium underline underline-offset-4" href={play} target="_blank" rel="noreferrer">
            Play the game
          </a>
        </p>
      ) : null}
      {track.length > 0 ? (
        <section>
          <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Track record</h3>
          <ul className="mt-2 space-y-2">
            {track.map((item) => (
              <li key={item.title} className="text-sm font-light">
                <span className="font-medium">{item.title}</span>
                <span className="mt-0.5 block text-[#231F20]/70">{trackLine(item)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {media.length > 0 ? (
        <section>
          <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Media</h3>
          <div className="mt-2 space-y-3">
            {media.map((item) => (
              item.kind === "video" ? (
                // House clips fill the card width. Cover keeps a tall frame from sitting in bars.
                <video key={item.id} src={item.url} muted loop playsInline autoPlay className="w-full rounded-2xl object-cover" />
              ) : (
                <img key={item.id} src={item.url} alt={item.caption} className="w-full rounded-2xl object-cover" />
              )
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function hasProof(trackCount: number, mediaCount: number, play: string | null): boolean {
  if (trackCount > 0) return true;
  if (mediaCount > 0) return true;
  if (play) return true;
  return false;
}

function trackLine(item: { views?: number; impressions?: number; detail?: string; source: string; as_of: string }): string {
  if (item.views && item.views > 0) return `${item.views.toLocaleString("en-CA")} views on ${item.source}, as of ${item.as_of}`;
  if (item.impressions && item.impressions > 0) {
    const note = item.detail ? ` ${item.detail}` : "";
    return `${item.impressions.toLocaleString("en-CA")} impressions on ${item.source}, as of ${item.as_of}.${note}`;
  }
  if (item.detail) return item.detail;
  return item.source;
}
