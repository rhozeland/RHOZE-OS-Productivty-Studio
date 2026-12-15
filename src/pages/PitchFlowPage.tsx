/**
 * Flow is a full-height pitch deck on the light canvas.
 * The card slides up. A drag has weight: it tilts, then commits or springs back.
 */
import { useCallback, useEffect, useState, type ReactNode, type WheelEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { ArrowDown, ArrowUp, Heart, X } from "lucide-react";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { MilestoneBar } from "@/components/pitch/MilestoneBar";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { formatCad } from "@/lib/backer-format";
import { HOUSE_MILESTONES, HOUSE_PITCHES } from "@/lib/pitch-demos";
import { listLivePitches, listMilestones, listProgress, listSavedIds, savePitch, type PitchRow } from "@/lib/pitch-db";
import { gestureFromDrag, gestureFromKey, gestureFromWheel, indexAfter, type PitchFlowAction } from "@/lib/pitch-flow";
import { topReward } from "@/lib/pitch-milestones";
import { daysLeftLabel, progressPercent } from "@/lib/pitch-status";
import { spring } from "@/lib/motion";

const PitchFlowPage = () => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-8, 8]);
  const pitches = useQuery({ queryKey: ["pitch-flow"], queryFn: listLivePitches, retry: false });
  const deck = pitches.data && pitches.data.length > 0 ? pitches.data : HOUSE_PITCHES;
  const saved = useQuery({ queryKey: ["pitch-saved", user?.id], queryFn: listSavedIds, enabled: !!user });
  const pitch = deck.length ? deck[((index % deck.length) + deck.length) % deck.length] : null;
  const progress = useQuery({
    queryKey: ["pitch-flow-progress", deck.map((item) => item.id).join(",")],
    enabled: !!pitches.data?.length,
    queryFn: () => listProgress(deck.map((item) => item.id)),
  });
  const milestones = useQuery({
    queryKey: ["pitch-flow-milestones", pitch?.id],
    enabled: !!pitch && !!pitches.data?.length,
    queryFn: () => listMilestones(pitch!.id),
  });
  const phases = (milestones.data?.length ? milestones.data : HOUSE_MILESTONES.filter((item) => item.pitch_id === pitch?.id)).map((item) => ({
    phase: item.phase,
    title: item.title,
    status: item.status,
    sortOrder: item.sort_order,
  }));

  const act = useCallback((action: PitchFlowAction) => {
    if (!pitch) return;
    if (action === "pledge") {
      setPledgeOpen(true);
      return;
    }
    if (action === "save") {
      if (!user) {
        requireAuth("Sign in to save a pitch.");
        return;
      }
      void savePitch(user.id, pitch.id).then(() => queryClient.invalidateQueries({ queryKey: ["pitch-saved"] }));
    }
    setIndex((current) => indexAfter(current, deck.length, action));
  }, [deck.length, pitch, queryClient, requireAuth, user]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const action = gestureFromKey(event.key);
      if (!action) return;
      event.preventDefault();
      act(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  const onWheel = (event: WheelEvent) => {
    if (pledgeOpen) return;
    const direction = gestureFromWheel(event.deltaX, event.deltaY, 48);
    if (!direction) return;
    act(direction === "up" ? "next" : direction === "down" ? "previous" : direction === "left" ? "skip" : "save");
  };

  const onDragEnd = (_event: unknown, info: PanInfo) => {
    const direction = gestureFromDrag(info.offset, 90);
    x.set(0);
    if (!direction) return;
    act(direction === "up" ? "next" : direction === "down" ? "previous" : direction === "left" ? "skip" : "save");
  };

  const raised = pitch ? progress.data?.get(pitch.id)?.total_pledged ?? (pitch.id.startsWith("1111") ? 3750 : 0) : 0;

  return (
    <main
      className="relative -mx-4 -mt-4 min-h-[calc(100vh-3.5rem)] overflow-hidden bg-[#F4F6F7] text-[#231F20] md:-mx-8"
      onWheel={onWheel}
    >
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#F24CAE]/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-10 h-80 w-80 rounded-full bg-[#7CD5F0]/35 blur-3xl" />
      <header className="relative flex items-center justify-between px-5 py-5 md:px-10">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/60">Flow</p>
        <Link to="/pitch" aria-label="Pitch Room" className="text-[11px] font-medium uppercase tracking-[0.18em]">Room</Link>
      </header>
      <div className="relative flex min-h-[70vh] items-center justify-center px-4 pb-28 md:pb-24">
        <AnimatePresence mode="wait">
          {pitch && (
            <motion.article
              key={pitch.id}
              style={{ x, rotate }}
              drag
              dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
              dragElastic={0.7}
              onDragEnd={onDragEnd}
              initial={{ opacity: 0, y: 72 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -120 }}
              transition={spring}
              className="w-full max-w-[420px] cursor-grab overflow-hidden rounded-[32px] bg-white/75 shadow-[0_30px_80px_-36px_rgba(35,31,32,0.45)] ring-1 ring-white active:cursor-grabbing"
            >
              <button type="button" className="block w-full text-left" onClick={() => setPledgeOpen(true)} aria-label={`Back ${pitch.title}`}>
                <PitchFace pitch={pitch} raised={raised} phases={phases} />
              </button>
            </motion.article>
          )}
        </AnimatePresence>
      </div>
      {pitch && (
        <div className="absolute inset-x-0 bottom-6 flex items-end justify-center gap-4">
          <IconButton label="Previous" onClick={() => act("previous")}><ArrowDown className="h-5 w-5" /></IconButton>
          <IconButton label="Skip" onClick={() => act("skip")}><X className="h-5 w-5" /></IconButton>
          <IconButton label="Save pitch" onClick={() => act("save")}>
            <Heart className={`h-5 w-5 ${saved.data?.has(pitch.id) ? "fill-[#F24CAE] text-[#F24CAE]" : ""}`} />
          </IconButton>
          <IconButton label="Next" onClick={() => act("next")}><ArrowUp className="h-5 w-5" /></IconButton>
          <button type="button" onClick={() => act("pledge")} className="mb-1 h-14 rounded-full bg-[#231F20] px-6 text-sm font-medium text-white">
            Back this
          </button>
        </div>
      )}
      {pitch && (
        <PledgeSheet open={pledgeOpen} onOpenChange={setPledgeOpen} projectId={pitch.id} title={pitch.title} tiers={pitch.rewards} />
      )}
    </main>
  );
};

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-14 w-14 place-items-center rounded-full bg-white/80 text-[#231F20] shadow-[0_10px_30px_-18px_rgba(35,31,32,0.5)] ring-1 ring-white backdrop-blur"
    >
      {children}
    </button>
  );
}

function PitchFace({
  pitch,
  raised,
  phases,
}: {
  pitch: PitchRow;
  raised: number;
  phases: { phase: string; title: string; status: string; sortOrder: number }[];
}) {
  const reward = topReward(pitch.rewards.map((item) => ({ name: item.name, minCad: item.min_cad })));
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div>
      {pitch.cover ? (
        <img src={pitch.cover} alt="" className="aspect-[4/5] w-full object-cover" />
      ) : (
        <div className="aspect-[4/5] w-full bg-[radial-gradient(120%_80%_at_80%_0%,#FAE704_0%,transparent_45%),linear-gradient(145deg,#F24CAE,#7CD5F0)]" />
      )}
      <div className="space-y-4 px-6 py-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">{pitch.creator_name || "Rhozeland"}</p>
          <h1 className="mt-2 font-display text-[2rem] font-medium leading-[1.05] tracking-[-0.03em]">{pitch.title}</h1>
        </div>
        <div>
          <div className="h-[3px] overflow-hidden rounded-full bg-[#231F20]/10">
            <div className="h-full rounded-full bg-[#F24CAE]" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-xs font-light tabular-nums text-[#231F20]/60">
            {formatCad(raised)} of {formatCad(pitch.goal_cad)} · {daysLeftLabel(pitch.deadline)}
          </p>
        </div>
        {reward && <p className="text-sm font-light">Top reward · {reward}</p>}
        <MilestoneBar milestones={phases} />
      </div>
    </div>
  );
}

export default PitchFlowPage;
