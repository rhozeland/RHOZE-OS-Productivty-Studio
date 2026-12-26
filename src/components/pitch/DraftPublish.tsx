import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import PitchRecordView from "@/components/pitch/PitchRecordView";
import { publishPitch, type PitchRow } from "@/lib/pitch-db";

export function DraftPublish({ pitchId }: { pitchId: string }) {
  const queryClient = useQueryClient();
  const publish = useMutation({
    mutationFn: () => publishPitch(pitchId),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["pitch-record", pitchId] }); },
  });
  return (
    <div className="mb-6 rounded-[24px] bg-white px-5 py-4 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-sm font-medium">This draft came from your rhozeland.com account.</p>
      <p className="mt-1 text-sm font-light text-[#231F20]/70">Review it, then publish when it is ready. Nothing is public until you publish.</p>
      <Button type="button" className="mt-3 rounded-full" disabled={publish.isPending} onClick={() => publish.mutate()}>
        {publish.isPending ? "Publishing" : "Publish pitch"}
      </Button>
      {publish.isError && <p className="mt-2 text-sm" role="alert">The pitch did not publish. Try again.</p>}
    </div>
  );
}

function ownsDraft(pitch: PitchRow, viewer: User | null) {
  if (!viewer) return false;
  if (pitch.status !== "draft") return false;
  return viewer.id === pitch.creator_id;
}

export function OwnedPitchRecord({
  pitch,
  raised,
  openPledge,
  viewer,
}: {
  pitch: PitchRow;
  raised: number;
  openPledge: boolean;
  viewer: User | null;
}) {
  return (
    <>
      {ownsDraft(pitch, viewer) ? <DraftPublish pitchId={pitch.id} /> : null}
      <PitchRecordView pitch={pitch} raised={raised} openPledge={openPledge} />
    </>
  );
}
