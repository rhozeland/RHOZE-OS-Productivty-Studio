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
  const deck = pitches.data ?? [];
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
  const phases = (milestones.data ?? []).map((item) => ({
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

  const raised = pitch ? progress.data?.get(pitch.id)?.total_pledged ?? 0 : 0;

  return (
    <main
      className="relative -mx-4 -mt-4 flex h-[calc(100dvh-8.75rem)] flex-col overflow-hidden bg-[#F4F6F7] text-[#231F20] md:-mx-8 md:h-[calc(100dvh-4.5rem)]"
      onWheel={onWheel}
    >
      <div className="pointer-events-none absolute -left-24 top-8 h-64 w-64 rounded-full bg-[#F24CAE]/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-10 bottom-8 h-64 w-64 rounded-full bg-[#7CD5F0]/30 blur-3xl" />
      <header className="relative flex shrink-0 items-center justify-between px-4 py-3 md:px-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/60">Flow</p>
        <Link to="/pitch" aria-label="Pitch Room" className="text-[11px] font-medium uppercase tracking-[0.18em]">Room</Link>
      </header>
      <div className="relative min-h-0 flex-1 px-3 pb-3 md:px-6">
        {pitches.isError && <p className="px-3 text-sm">Pitches could not load. Try again.</p>}
        {pitches.isSuccess && deck.length === 0 && <p className="px-3 text-sm">No pitches yet.</p>}
        <AnimatePresence mode="wait">
          {pitch && (
            <motion.article
              key={pitch.id}
              style={{ x, rotate }}
              drag
              dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
              dragElastic={0.7}
              onDragEnd={onDragEnd}
              initial={{ opacity: 0, y: 48 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -80 }}
              transition={spring}
              className="relative mx-auto h-full max-w-[460px] cursor-grab overflow-hidden rounded-[28px] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.45)] ring-1 ring-white active:cursor-grabbing"
            >
              <PitchFace
                pitch={pitch}
                raised={raised}
                phases={phases}
                saved={!!saved.data?.has(pitch.id)}
                onPledge={() => act("pledge")}
                onSave={() => act("save")}
                onSkip={() => act("skip")}
                onNext={() => act("next")}
                onPrevious={() => act("previous")}
              />
            </motion.article>
          )}
        </AnimatePresence>
      </div>
      {pitch && (
        <PledgeSheet open={pledgeOpen} onOpenChange={setPledgeOpen} projectId={pitch.id} title={pitch.title} tiers={pitch.rewards} />
      )}
    </main>
  );
};

function GlassIcon({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className="grid h-12 w-12 place-items-center rounded-full bg-white/70 text-[#231F20] shadow-[0_10px_30px_-18px_rgba(35,31,32,0.55)] ring-1 ring-white backdrop-blur-md"
    >
      {children}
    </button>
  );
}

function PitchFace({
  pitch,
  raised,
  phases,
  saved,
  onPledge,
  onSave,
  onSkip,
  onNext,
  onPrevious,
}: {
  pitch: PitchRow;
  raised: number;
  phases: { phase: string; title: string; status: string; sortOrder: number }[];
  saved: boolean;
  onPledge: () => void;
  onSave: () => void;
  onSkip: () => void;
  onNext: () => void;
  onPrevious: () => void;
}) {
  const reward = topReward(pitch.rewards.map((item) => ({ name: item.name, minCad: item.min_cad })));
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div className="relative h-full w-full">
      {pitch.cover ? (
        <img src={pitch.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_80%_0%,#FAE704_0%,transparent_45%),linear-gradient(145deg,#F24CAE,#7CD5F0)]" />
      )}
      <button type="button" className="absolute inset-0" aria-label={`Back ${pitch.title}`} onClick={onPledge} />
      <div className="absolute inset-x-0 bottom-0 bg-white/72 px-4 pb-4 pt-5 backdrop-blur-xl">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">{pitch.creator_name || "Rhozeland"}</p>
        <h1 className="mt-1 font-display text-[1.7rem] font-medium leading-[1.05] tracking-[-0.03em]">{pitch.title}</h1>
        <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-[#231F20]/10">
          <div className="h-full rounded-full bg-[#F24CAE]" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs font-light tabular-nums text-[#231F20]/70">
          {formatCad(raised)} of {formatCad(pitch.goal_cad)} · {daysLeftLabel(pitch.deadline)}
        </p>
        {reward && <p className="mt-1 text-xs font-light">Top reward · {reward}</p>}
        <div className="mt-3"><MilestoneBar milestones={phases} /></div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <GlassIcon label="Previous" onClick={onPrevious}><ArrowDown className="h-5 w-5" /></GlassIcon>
            <GlassIcon label="Skip" onClick={onSkip}><X className="h-5 w-5" /></GlassIcon>
            <GlassIcon label="Save pitch" onClick={onSave}>
              <Heart className={`h-5 w-5 ${saved ? "fill-[#F24CAE] text-[#F24CAE]" : ""}`} />
            </GlassIcon>
            <GlassIcon label="Next" onClick={onNext}><ArrowUp className="h-5 w-5" /></GlassIcon>
          </div>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPledge();
            }}
            className="h-12 shrink-0 rounded-full bg-[#231F20] px-5 text-sm font-medium text-white"
          >
            Back this
          </button>
        </div>
      </div>
    </div>
  );
}

export default PitchFlowPage;
