/**
 * Flow Mode: one card. Up and down change the pitch. Left is the project.
 * Right is the people. Double tap likes. Crypto stays off this card.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type WheelEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { Bookmark, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Heart, Share2, UserRound } from "lucide-react";
import { FlowViewToggle } from "@/components/pitch/FlowViewToggle";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { HouseProof } from "@/components/pitch/HouseProof";
import { MilestoneBar } from "@/components/pitch/MilestoneBar";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useManageablePitches } from "@/hooks/useManageablePitches";
import { formatCad } from "@/lib/backer-format";
import { spring } from "@/lib/motion";
import {
  followerCounts,
  likeCounts,
  listFlowPeople,
  listLivePitches,
  listMilestones,
  listMyFollowIds,
  listMyLikeIds,
  listProgress,
  listReceipts,
  listSavedIds,
  listUpdates,
  savePitch,
  setFollow,
  setPitchLike,
  unsavePitch,
  type FlowPerson,
  type PitchRow,
} from "@/lib/pitch-db";
import {
  gestureFromDrag,
  gestureFromKey,
  gestureFromWheel,
  indexAfter,
  stepPanel,
  type FlowPanel,
} from "@/lib/pitch-flow";
import { showcaseProject } from "@/lib/rhozeland-projects";

const PANELS: { id: FlowPanel; label: string }[] = [
  { id: "project", label: "Project" },
  { id: "pitch", label: "Pitch" },
  { id: "people", label: "People" },
];

const PHASE: Record<string, string> = {
  planned: "Planned",
  in_progress: "In progress",
  delivered: "Delivered",
  verified: "Verified",
};

const GATE_COPY = {
  like: "Sign in to like this pitch.",
  follow: "Sign in to follow.",
  save: "Sign in to save this pitch.",
};

type Gate = keyof typeof GATE_COPY;
type Slide = "left" | "right" | "up" | "down";

const ENTER: Record<Slide, { x: number; y: number }> = {
  left: { x: 72, y: 0 },
  right: { x: -72, y: 0 },
  up: { x: 0, y: 64 },
  down: { x: 0, y: -64 },
};

const EXIT: Record<Slide, { x: number; y: number }> = {
  left: { x: -72, y: 0 },
  right: { x: 72, y: 0 },
  up: { x: 0, y: -64 },
  down: { x: 0, y: 64 },
};

function proofHref(slug: string): string | null {
  const project = showcaseProject(slug.replace(/-demo$/, ""));
  return project?.solscan || null;
}

const PitchFlowPage = ({ onGrid }: { onGrid: () => void }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  const [panel, setPanel] = useState<FlowPanel>("pitch");
  const [slide, setSlide] = useState<Slide>("up");
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);
  const [burst, setBurst] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const lock = useRef(0);
  const lastTap = useRef(0);
  const jumped = useRef("");
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-180, 180], [-5, 5]);

  const pitches = useQuery({ queryKey: ["pitch-flow"], queryFn: listLivePitches, retry: false });
  // Manage stays hidden until we know this person runs the project.
  const manageable = useManageablePitches();
  // Cozal is the flagship tour, so it leads the deck.
  const deck = [...(pitches.data ?? [])].sort((a, b) => Number(b.slug.toLowerCase().includes("cozal")) - Number(a.slug.toLowerCase().includes("cozal")));
  const pitch = deck.length ? deck[((index % deck.length) + deck.length) % deck.length] : null;
  const ids = deck.map((item) => item.id).join(",");

  const progress = useQuery({
    queryKey: ["pitch-flow-progress", ids],
    enabled: deck.length > 0,
    queryFn: () => listProgress(deck.map((item) => item.id)),
  });
  const milestones = useQuery({
    queryKey: ["pitch-flow-milestones", pitch?.id],
    enabled: !!pitch,
    queryFn: () => listMilestones(pitch!.id),
  });
  const updates = useQuery({
    queryKey: ["pitch-flow-updates", pitch?.id],
    enabled: !!pitch,
    queryFn: () => listUpdates(pitch!.id),
  });
  const receipts = useQuery({
    queryKey: ["pitch-flow-receipts", pitch?.id],
    enabled: !!pitch,
    queryFn: () => listReceipts(pitch!.id),
  });
  const people = useQuery({
    queryKey: ["pitch-flow-people", pitch?.id],
    enabled: !!pitch,
    queryFn: () => listFlowPeople(pitch!),
  });
  const likes = useQuery({
    queryKey: ["pitch-like-counts", ids],
    enabled: deck.length > 0,
    queryFn: () => likeCounts(deck.map((item) => item.id)),
  });
  const mine = useQuery({
    queryKey: ["pitch-my-likes", user?.id],
    enabled: !!user,
    queryFn: listMyLikeIds,
  });
  const saved = useQuery({
    queryKey: ["pitch-saved", user?.id],
    enabled: !!user,
    queryFn: listSavedIds,
  });
  const followed = useQuery({
    queryKey: ["pitch-my-follows", user?.id],
    enabled: !!user,
    queryFn: listMyFollowIds,
  });
  const personIds = (people.data ?? []).map((person) => person.userId).filter(Boolean).join(",");
  const followers = useQuery({
    queryKey: ["pitch-follower-counts", personIds],
    enabled: personIds.length > 0,
    queryFn: () => followerCounts(personIds.split(",")),
  });

  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("pitch");
    if (!requested || !deck.length || jumped.current === requested) return;
    const found = deck.findIndex((item) => item.id === requested);
    if (found >= 0) {
      jumped.current = requested;
      setIndex(found);
      setPanel("pitch");
    }
  }, [deck, location.search]);

  const goDeck = useCallback((action: "next" | "previous") => {
    setSlide(action === "next" ? "up" : "down");
    setIndex((current) => indexAfter(current, deck.length, action));
  }, [deck.length]);

  const goPanel = useCallback((direction: "left" | "right") => {
    setSlide(direction);
    setPanel((current) => stepPanel(current, direction));
  }, []);

  const act = useCallback((direction: "up" | "down" | "left" | "right") => {
    const now = Date.now();
    if (now - lock.current < 380) return;
    lock.current = now;
    if (direction === "up") goDeck("next");
    else if (direction === "down") goDeck("previous");
    else goPanel(direction);
  }, [goDeck, goPanel]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (pledgeOpen || gate) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const gesture = gestureFromKey(event.key);
      if (!gesture) return;
      event.preventDefault();
      act(gesture.kind === "deck" ? (gesture.action === "next" ? "up" : "down") : gesture.direction);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, gate, pledgeOpen]);

  const onWheel = (event: WheelEvent) => {
    if (pledgeOpen || gate) return;
    const scrolling = (event.target as HTMLElement).closest("[data-panel-scroll]");
    if (scrolling && Math.abs(event.deltaY) >= Math.abs(event.deltaX)) return;
    const direction = gestureFromWheel(event.deltaX, event.deltaY, 48);
    if (direction) act(direction);
  };

  const onDragEnd = (_event: unknown, info: PanInfo) => {
    x.set(0);
    const direction = gestureFromDrag(info.offset, 70);
    if (direction) act(direction);
  };

  const requireUser = (reason: Gate) => {
    if (user) return true;
    setGate(reason);
    return false;
  };

  const toggleLike = async (forceOn = false) => {
    if (!pitch || !requireUser("like")) return;
    const on = forceOn ? true : !mine.data?.has(pitch.id);
    if (forceOn && mine.data?.has(pitch.id)) {
      setBurst(true);
      window.setTimeout(() => setBurst(false), 700);
      return;
    }
    setNote("");
    if (on) setBurst(true);
    try {
      await setPitchLike(user!.id, pitch.id, on);
      await queryClient.invalidateQueries({ queryKey: ["pitch-my-likes"] });
      await queryClient.invalidateQueries({ queryKey: ["pitch-like-counts"] });
    } catch {
      setNote("Couldn't save that like.");
    } finally {
      window.setTimeout(() => setBurst(false), 700);
    }
  };

  const toggleSave = async () => {
    if (!pitch || !requireUser("save")) return;
    setNote("");
    try {
      if (saved.data?.has(pitch.id)) await unsavePitch(pitch.id);
      else await savePitch(user!.id, pitch.id);
      await queryClient.invalidateQueries({ queryKey: ["pitch-saved"] });
    } catch {
      setNote("Couldn't save this pitch.");
    }
  };

  const toggleFollow = async (personId: string) => {
    if (!personId || !requireUser("follow")) return;
    setNote("");
    try {
      await setFollow(user!.id, personId, !followed.data?.has(personId));
      await queryClient.invalidateQueries({ queryKey: ["pitch-my-follows"] });
      await queryClient.invalidateQueries({ queryKey: ["pitch-follower-counts"] });
    } catch {
      setNote("Couldn't update that follow.");
    }
  };

  const share = async () => {
    if (!pitch) return;
    const url = `${window.location.origin}/pitch/${pitch.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setNote(url);
    }
  };

  const onCoverClick = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) void toggleLike(true);
    lastTap.current = now;
  };

  const raised = pitch ? progress.data?.get(pitch.id)?.total_pledged ?? 0 : 0;
  const creator = people.data?.[0];
  const here = `${location.pathname}${location.search}`;

  return (
    <main
      className="relative -mx-4 -mt-4 flex h-[calc(100dvh-8.75rem)] flex-col overflow-hidden bg-[#F4F6F7] text-[#231F20] md:-mx-8 md:-mt-8 md:h-[calc(100dvh-3.5rem)]"
      onWheel={onWheel}
      data-flow-panel={panel}
    >
      <div className="pointer-events-none absolute -left-24 top-8 h-64 w-64 rounded-full bg-[#F24CAE]/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-10 bottom-8 h-64 w-64 rounded-full bg-[#7CD5F0]/30 blur-3xl" />
      <header className="relative shrink-0 px-4 py-3 md:px-8">
        <FlowViewToggle view="flow" onChange={(next) => { if (next === "grid") onGrid(); }} />
      </header>
      <div className="relative min-h-0 flex-1 px-3 pb-3 md:px-6">
        {pitches.isError && <p className="px-3 text-sm">Pitches could not load. Try again.</p>}
        {pitches.isSuccess && deck.length === 0 && <p className="px-3 text-sm">No pitches yet.</p>}
        {pitch && (
          <div className="relative mx-auto h-full w-full max-w-[40rem] lg:max-w-[48rem]">
          <motion.article
            style={{ x, rotate }}
            drag={panel === "pitch"}
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            dragElastic={0.35}
            onDragEnd={onDragEnd}
            className="relative mx-auto h-full max-w-[640px] cursor-grab overflow-hidden rounded-[28px] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.45)] ring-1 ring-white active:cursor-grabbing"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`${pitch.id}-${panel}`}
                initial={{ ...ENTER[slide], opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                exit={{ ...EXIT[slide], opacity: 0 }}
                transition={spring}
                className="absolute inset-0"
              >
                {panel === "pitch" && (
                  <PitchFace
                    pitch={pitch}
                    raised={raised}
                    creator={creator}
                    burst={burst}
                    onCoverClick={onCoverClick}
                    onPeople={() => { setSlide("right"); setPanel("people"); }}
                  />
                )}
                {panel === "project" && (
                  <ProjectFace
                    pitch={pitch}
                    raised={raised}
                    phases={(milestones.data ?? []).map((item) => ({ phase: item.phase, title: item.title, status: item.status, sortOrder: item.sort_order, amountCad: item.amount_cad }))}
                    updates={updates.data ?? []}
                    receipts={receipts.data ?? []}
                    proof={proofHref(pitch.slug)}
                    canManage={manageable.data?.has(pitch.id) ?? false}
                    onSwipe={goPanel}
                  />
                )}
                {panel === "people" && (
                  <PeopleFace
                    pitch={pitch}
                    people={people.data ?? []}
                    followed={followed.data}
                    counts={followers.data}
                    onFollow={(id) => { void toggleFollow(id); }}
                    onSwipe={goPanel}
                  />
                )}
              </motion.div>
            </AnimatePresence>

            <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center">
              <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/75 px-3 py-2 shadow-sm ring-1 ring-white backdrop-blur-md" role="tablist" aria-label="Card panels">
                {PANELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={panel === item.id}
                    aria-label={item.label}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => { setSlide(item.id === "project" ? "left" : item.id === "people" ? "right" : "up"); setPanel(item.id); }}
                    className="grid place-items-center"
                  >
                    <span className={`block rounded-full ${panel === item.id ? "h-2 w-2 bg-[#231F20]" : "h-1.5 w-1.5 bg-[#231F20]/30"}`} />
                  </button>
                ))}
                <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#231F20]/70">
                  {PANELS.find((item) => item.id === panel)?.label}
                </span>
              </div>
            </div>

            {panel === "pitch" && (
              <ActionRail
                liked={!!mine.data?.has(pitch.id)}
                likeCount={likes.data?.get(pitch.id) ?? 0}
                following={!!creator && !!followed.data?.has(creator.userId)}
                saved={!!saved.data?.has(pitch.id)}
                copied={copied}
                onLike={() => { void toggleLike(false); }}
                onFollow={() => { if (creator) void toggleFollow(creator.userId); }}
                onSave={() => { void toggleSave(); }}
                onShare={() => { void share(); }}
                onPledge={() => setPledgeOpen(true)}
              />
            )}
          </motion.article>
          {/* Arrows sit in the gutter, not on the picture or the title. */}
          <EdgeButtons onDeck={goDeck} onPanel={goPanel} />
          </div>
        )}
        {note && <p className="mt-2 text-center text-xs text-[#231F20]/70">{note}</p>}
      </div>

      {pitch && (
        <PledgeSheet open={pledgeOpen} onOpenChange={setPledgeOpen} projectId={pitch.id} title={pitch.title} tiers={pitch.rewards} />
      )}
      <Sheet open={!!gate} onOpenChange={(open) => { if (!open) setGate(null); }}>
        <SheetContent side="bottom" className="mx-auto max-w-md rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">{gate ? GATE_COPY[gate] : "Sign in"}</SheetTitle>
            <SheetDescription>It's free, and you'll come back to this card.</SheetDescription>
          </SheetHeader>
          <Button type="button" className="mt-6 w-full rounded-full" onClick={() => navigate(`/auth?redirect=${encodeURIComponent(here)}`)}>
            Sign in
          </Button>
        </SheetContent>
      </Sheet>
    </main>
  );
};

function EdgeButtons({
  onDeck,
  onPanel,
}: {
  onDeck: (action: "next" | "previous") => void;
  onPanel: (direction: "left" | "right") => void;
}) {
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <>
      <GlassButton className="absolute left-1 top-1/2 z-20 hidden -translate-y-1/2 lg:grid" label="Project" onClick={() => onPanel("left")} onPointerDown={stop}>
        <ChevronLeft className="h-5 w-5" />
      </GlassButton>
      <GlassButton className="absolute right-16 top-1/2 z-20 hidden -translate-y-1/2 lg:grid" label="People" onClick={() => onPanel("right")} onPointerDown={stop}>
        <ChevronRight className="h-5 w-5" />
      </GlassButton>
      <div className="absolute right-1 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2 lg:flex">
        <GlassButton label="Next pitch" onClick={() => onDeck("next")} onPointerDown={stop}><ChevronUp className="h-5 w-5" /></GlassButton>
        <GlassButton label="Previous pitch" onClick={() => onDeck("previous")} onPointerDown={stop}><ChevronDown className="h-5 w-5" /></GlassButton>
      </div>
    </>
  );
}

function GlassButton({
  label, onClick, onPointerDown, className = "", children,
}: {
  label: string;
  onClick: () => void;
  onPointerDown: (event: { stopPropagation: () => void }) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={onPointerDown}
      onClick={(event) => { event.stopPropagation(); onClick(); }}
      className={`grid h-11 w-11 place-items-center rounded-full bg-white/75 text-[#231F20] shadow-sm ring-1 ring-white backdrop-blur-md ${className}`}
    >
      {children}
    </button>
  );
}

function PitchFace({
  pitch, raised, creator, burst, onCoverClick, onPeople,
}: {
  pitch: PitchRow;
  raised: number;
  creator: FlowPerson | undefined;
  burst: boolean;
  onCoverClick: () => void;
  onPeople: () => void;
}) {
  const pct = pitch.goal_cad > 0 ? Math.min(100, Math.round((raised / pitch.goal_cad) * 100)) : 0;
  return (
    <div className="relative h-full w-full" onClick={onCoverClick}>
      {pitch.cover ? (
        <BleedCover src={pitch.cover} fit={coverFit(pitch.cover)} />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_80%_0%,#FAE704_0%,transparent_42%),linear-gradient(160deg,#F24CAE,#7CD5F0)]" />
      )}
      {/* Soft dark fade so the title stays readable on a light cover. */}
      <div className="absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-[#231F20]/90 via-[#231F20]/55 to-transparent" />
      <button
        type="button"
        className="absolute left-4 top-16 z-10 flex max-w-[70%] items-center gap-2 rounded-full bg-white/80 py-1 pl-1 pr-3 text-left shadow-sm ring-1 ring-white backdrop-blur-md"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); onPeople(); }}
      >
        <Avatar person={creator} name={creator?.name || pitch.creator_name || "Rhozeland"} />
        <span className="truncate text-sm font-medium">{creator?.name || pitch.creator_name || "Rhozeland"}</span>
      </button>
      <div className="absolute inset-x-5 bottom-24 text-white">
        {pitch.goal_cad > 0 && (
          <div className="mb-3 inline-block max-w-[10.5rem] rounded-2xl bg-[#231F20]/80 px-3 py-2 backdrop-blur-sm">
            {/* A dark chip keeps the CAD goal readable and clear of the cover type. */}
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/80">Goal, CAD</p>
            <p className="font-display text-2xl tabular-nums leading-none">{formatCad(pitch.goal_cad)}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs tabular-nums text-white/80">{formatCad(raised)} pledged</p>
          </div>
        )}
        <h1 className="font-display text-4xl font-medium leading-[0.95] tracking-tight drop-shadow-[0_2px_16px_rgba(35,31,32,0.9)]">{pitch.title}</h1>
      </div>
      <AnimatePresence>
        {burst && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.35, opacity: 0 }}
            transition={spring}
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <Heart className="h-20 w-20 fill-[#F24CAE] text-[#F24CAE] drop-shadow" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ActionRail({
  liked, likeCount, following, saved, copied, onLike, onFollow, onSave, onShare, onPledge,
}: {
  liked: boolean;
  likeCount: number;
  following: boolean;
  saved: boolean;
  copied: boolean;
  onLike: () => void;
  onFollow: () => void;
  onSave: () => void;
  onShare: () => void;
  onPledge: () => void;
}) {
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <div className="absolute inset-x-3 bottom-3 z-20 flex items-center gap-2 rounded-full bg-white/80 p-2 shadow-sm ring-1 ring-white backdrop-blur-xl">
      <RailButton label={`Like, ${likeCount}`} onClick={onLike} onPointerDown={stop}>
        <Heart className={`h-4 w-4 ${liked ? "fill-[#F24CAE] text-[#F24CAE]" : ""}`} />
        <span className="tabular-nums">{likeCount}</span>
      </RailButton>
      <RailButton label={following ? "Following" : "Follow creator"} onClick={onFollow} onPointerDown={stop}>
        <UserRound className={`h-4 w-4 ${following ? "text-[#F24CAE]" : ""}`} />
      </RailButton>
      <RailButton label={saved ? "Saved" : "Save"} onClick={onSave} onPointerDown={stop}>
        <Bookmark className={`h-4 w-4 ${saved ? "fill-[#231F20]" : ""}`} />
      </RailButton>
      <RailButton label={copied ? "Link copied" : "Share"} onClick={onShare} onPointerDown={stop}>
        <Share2 className="h-4 w-4" />
      </RailButton>
      <button
        type="button"
        onPointerDown={stop}
        onClick={(event) => { event.stopPropagation(); onPledge(); }}
        className="ml-auto h-11 shrink-0 rounded-full bg-[#231F20] px-4 text-sm font-medium text-white"
      >
        Back this
      </button>
    </div>
  );
}

function RailButton({
  label, onClick, onPointerDown, children,
}: {
  label: string;
  onClick: () => void;
  onPointerDown: (event: { stopPropagation: () => void }) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={onPointerDown}
      onClick={(event) => { event.stopPropagation(); onClick(); }}
      className="inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm text-[#231F20]"
    >
      {children}
    </button>
  );
}

function useSideSwipe(onSwipe: (direction: "left" | "right") => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (event: { clientX: number; clientY: number; stopPropagation: () => void }) => {
      event.stopPropagation();
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerUp: (event: { clientX: number; clientY: number }) => {
      if (!start.current) return;
      const direction = gestureFromDrag({ x: event.clientX - start.current.x, y: event.clientY - start.current.y }, 64);
      start.current = null;
      if (direction === "left" || direction === "right") onSwipe(direction);
    },
  };
}

function ProjectFace({
  pitch, raised, phases, updates, receipts, proof, canManage, onSwipe,
}: {
  pitch: PitchRow;
  raised: number;
  phases: { phase: string; title: string; status: string; sortOrder: number; amountCad: number | null }[];
  updates: { id: string; body: string; created_at: string }[];
  receipts: { id: string; amount_cad: number; proof: string; milestone_id: string }[];
  proof: string | null;
  canManage: boolean;
  onSwipe: (direction: "left" | "right") => void;
}) {
  const swipe = useSideSwipe(onSwipe);
  const pct = pitch.goal_cad > 0 ? Math.min(100, Math.round((raised / pitch.goal_cad) * 100)) : 0;
  return (
    <div className="relative h-full overflow-hidden">
      {pitch.cover && <img src={pitch.cover} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" />}
      <div className="absolute inset-0 bg-[#F4F6F7]/55" />
      <div data-panel-scroll className="relative h-full overflow-y-auto px-4 pb-8 pt-16" {...swipe}>
        <div className="overflow-hidden rounded-[24px] bg-white/75 shadow-sm ring-1 ring-white backdrop-blur-xl">
          {pitch.cover && (
            <div className="relative h-64 bg-[#F4F6F7]">
              <BleedCover src={pitch.cover} fit={coverFit(pitch.cover)} />
            </div>
          )}
          <div className="px-5 pb-5">
          {pitch.slug.toLowerCase().includes("cozal") && (
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Flagship</p>
          )}
          <h2 className="mt-2 font-display text-3xl font-medium leading-tight">{pitch.title}</h2>
          {pitch.goal_cad > 0 && (
            <section className="mt-4">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Goal, CAD</h3>
              <p className="mt-2 font-display text-4xl tabular-nums">{formatCad(pitch.goal_cad)}</p>
              <p className="mt-1 text-sm tabular-nums text-[#231F20]/70">{formatCad(raised)} pledged</p>
              <p className="mt-2 text-sm font-light text-[#231F20]/70">If the goal isn't met, you're fully refunded.</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#231F20]/10">
                <div className="h-full rounded-full bg-[#F24CAE]" style={{ width: `${pct}%` }} />
              </div>
            </section>
          )}
          {pitch.slug.toLowerCase().includes("cozal") && (
            <section className="mt-5">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Marketing included</h3>
              <p className="mt-2 text-sm font-light leading-relaxed">{pitch.contribution || "Marketing for the live run is included."}</p>
            </section>
          )}
          <section className="mt-5">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Story</h3>
            <p className="mt-2 text-sm font-light leading-relaxed">{pitch.story || pitch.summary || "No story yet."}</p>
            {pitch.cultural_context && <p className="mt-3 text-sm font-light leading-relaxed">{pitch.cultural_context}</p>}
            {pitch.contribution && !pitch.slug.toLowerCase().includes("cozal") && <p className="mt-3 text-sm font-light leading-relaxed">{pitch.contribution}</p>}
            <HouseProof pitchId={pitch.id} />
          </section>
          <section className="mt-6">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Phases</h3>
            {phases.length > 0 ? (
              <>
                <div className="mt-3"><MilestoneBar milestones={phases} /></div>
                <ul className="mt-4 space-y-2">
                  {phases.map((item) => (
                    <li key={`${item.phase}-${item.title}`} className="flex items-baseline justify-between gap-3 text-sm">
                      <span>
                        <span className="font-medium">{item.phase}</span>
                        <span className="mt-0.5 block font-light text-[#231F20]/70">{item.title}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-[#231F20]/55">
                        {item.amountCad != null && <span className="block tabular-nums">{formatCad(item.amountCad)}</span>}
                        {PHASE[item.status] || item.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="mt-2 text-sm font-light">No phases yet.</p>}
          </section>
          <section className="mt-6">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Rewards</h3>
            {pitch.rewards.length === 0 && <p className="mt-2 text-sm font-light">No rewards listed.</p>}
            <ul className="mt-2 space-y-2">
              {pitch.rewards.map((reward) => (
                <li key={reward.name} className="text-sm">
                  <p className="font-medium">{reward.name}</p>
                  <p className="font-light text-[#231F20]/70">From {formatCad(reward.min_cad)}. {reward.description}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-6">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Updates</h3>
            {updates.length === 0 && <p className="mt-2 text-sm font-light">No updates yet.</p>}
            <ul className="mt-2 space-y-3">
              {updates.map((update) => (
                <li key={update.id} className="text-sm">
                  <p className="font-light leading-relaxed">{update.body}</p>
                  <p className="mt-1 text-xs text-[#231F20]/50">{new Date(update.created_at).toLocaleDateString("en-CA")}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-6">
            <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Completion receipts</h3>
            {receipts.length === 0 && <p className="mt-2 text-sm font-light">No receipts yet.</p>}
            <ul className="mt-2 space-y-3">
              {receipts.map((receipt) => (
                <li key={receipt.id} className="text-sm">
                  <p className="tabular-nums">{formatCad(receipt.amount_cad)}</p>
                  {receipt.proof.startsWith("/") ? (
                    <img src={receipt.proof} alt="" className="mt-2 aspect-[4/3] w-full rounded-2xl object-cover" />
                  ) : (
                    <p className="mt-1 font-light text-[#231F20]/70">{receipt.proof}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {proof && (
            <p className="mt-6 text-xs font-light text-[#231F20]/55">
              On-chain proof. <a className="underline underline-offset-4" href={proof} target="_blank" rel="noreferrer">Open the record</a>
            </p>
          )}
          {canManage && (
            <p className="mt-6 text-xs font-light text-[#231F20]/55">
              <ManagePitchLink pitchId={pitch.id} />
            </p>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PeopleFace({
  pitch, people, followed, counts, onFollow, onSwipe,
}: {
  pitch: PitchRow;
  people: FlowPerson[];
  followed: Set<string> | undefined;
  counts: Map<string, number> | undefined;
  onFollow: (id: string) => void;
  onSwipe: (direction: "left" | "right") => void;
}) {
  const swipe = useSideSwipe(onSwipe);
  const line = pitch.summary.split(".")[0];
  return (
    <div className="relative h-full overflow-hidden">
      {pitch.cover && <img src={pitch.cover} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" />}
      <div className="absolute inset-0 bg-white/25" />
      <div data-panel-scroll className="relative h-full overflow-y-auto px-4 pb-8 pt-16" {...swipe}>
        <div className="space-y-3">
          {people.length === 0 && <p className="rounded-[24px] bg-white/75 p-5 text-sm font-light ring-1 ring-white">No people listed yet.</p>}
          {people.map((person, index) => (
            <PersonCard key={person.key} person={person} index={index} line={line} counts={counts} followed={followed} onFollow={onFollow} />
          ))}
          <a href="https://www.rhozeland.com" className="block rounded-[24px] bg-white/75 p-4 shadow-sm ring-1 ring-white backdrop-blur-xl" onPointerDown={(event) => event.stopPropagation()}>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Creative house</p>
            <p className="mt-1 text-base font-medium">Made with Rhozeland</p>
            <p className="mt-1 text-sm font-light text-[#231F20]/70">The portfolio lives at rhozeland.com</p>
          </a>
        </div>
      </div>
    </div>
  );
}

function PersonCard({
  person, index, line, counts, followed, onFollow,
}: {
  person: FlowPerson;
  index: number;
  line: string;
  counts: Map<string, number> | undefined;
  followed: Set<string> | undefined;
  onFollow: (id: string) => void;
}) {
  return (
    <article className="rounded-[24px] bg-white/75 p-4 shadow-sm ring-1 ring-white backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <Avatar person={person} name={person.name} large />
        <PersonCopy person={person} index={index} line={line} counts={counts} followed={followed} onFollow={onFollow} />
      </div>
    </article>
  );
}

function personBio(person: FlowPerson, index: number, line: string): string {
  if (person.bio) return person.bio;
  if (index === 0) return line;
  if (person.name === "Rhozeland") return "The Toronto creative house.";
  return "";
}

function followerCount(userId: string, counts: Map<string, number> | undefined): number {
  if (!userId) return 0;
  const count = counts?.get(userId);
  if (!count) return 0;
  return count;
}

function PersonCopy({
  person, index, line, counts, followed, onFollow,
}: {
  person: FlowPerson;
  index: number;
  line: string;
  counts: Map<string, number> | undefined;
  followed: Set<string> | undefined;
  onFollow: (id: string) => void;
}) {
  const bio = personBio(person, index, line);
  const count = followerCount(person.userId, counts);
  const following = followed ? followed.has(person.userId) : false;
  return (
    <div className="min-w-0 flex-1">
      <PersonName person={person} />
      <p className="text-xs uppercase tracking-[0.14em] text-[#231F20]/50">{person.role}</p>
      {bio ? <p className="mt-2 text-sm font-light leading-relaxed">{bio}</p> : null}
      <div className="mt-3 flex items-center gap-3">
        <FollowButton userId={person.userId} following={following} onFollow={onFollow} />
        {person.userId ? <span className="text-xs tabular-nums text-[#231F20]/55">{count} followers</span> : null}
      </div>
    </div>
  );
}

function PersonName({ person }: { person: FlowPerson }) {
  if (!person.href) return <p className="text-base font-medium">{person.name}</p>;
  return (
    <Link to={person.href} className="text-base font-medium underline-offset-4 hover:underline" onPointerDown={(event) => event.stopPropagation()}>
      {person.name}
    </Link>
  );
}

function FollowButton({ userId, following, onFollow }: { userId: string; following: boolean; onFollow: (id: string) => void }) {
  if (!userId) return null;
  const label = following ? "Following" : "Follow";
  return (
    <button
      type="button"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { event.stopPropagation(); onFollow(userId); }}
      className="h-9 rounded-full bg-[#231F20] px-3 text-xs font-medium text-white"
    >
      {label}
    </button>
  );
}

function Avatar({ person, name, large = false }: { person: FlowPerson | undefined; name: string; large?: boolean }) {
  const size = large ? "h-14 w-14 text-lg" : "h-9 w-9 text-sm";
  if (person?.avatar) {
    return <img src={person.avatar} alt="" className={`${size} shrink-0 rounded-full object-cover ring-2 ring-white`} />;
  }
  const letters = name.split(/[^A-Za-z]+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || "R";
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-full bg-[linear-gradient(145deg,#F24CAE,#7CD5F0)] font-medium text-[#231F20] ring-2 ring-white`}>
      {letters}
    </span>
  );
}

/** Artwork with a baked-in title is shown whole, on a blurred fill, so the words are not sliced. */
function coverFit(src: string): "cover" | "contain" {
  return /holy-water|lisa\.jpg|angels-in-the-snow|greatest-gift/.test(src) ? "contain" : "cover";
}

function BleedCover({ src, fit }: { src: string; fit: "cover" | "contain" }) {
  if (fit === "cover") {
    return <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  }
  return (
    <>
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" />
      <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain" />
    </>
  );
}

export default PitchFlowPage;
