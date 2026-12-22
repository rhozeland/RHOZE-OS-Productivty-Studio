import { useEffect, useState } from "react";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { motion } from "framer-motion";
import { spring } from "@/lib/motion";
import { phaseIsStored, phaseStatusLabel, type WorkspacePhase } from "@/lib/workspace-editor";

type Props = {
  cover: string | null;
  phases: WorkspacePhase[];
  loading: boolean;
  editing: boolean;
  /** Phases can be ticked off here (projects only). */
  canToggleDone: boolean;
  canRemove: boolean;
  busy: boolean;
  onAdd: (title: string) => void;
  onSave: (phase: WorkspacePhase, patch: { title: string; date: string | null }) => void;
  onDone: (phase: WorkspacePhase, done: boolean) => void;
  onRemove: (phase: WorkspacePhase) => void;
};

function dateLabel(date: string | null): string {
  if (!date) return "Date open";
  const parsed = new Date(`${date.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return "Date open";
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** The roadmap panel: the project's cover behind a row of glass phase cards. */
export function WorkspaceRoadmap({ cover, phases, loading, editing, canToggleDone, canRemove, busy, onAdd, onSave, onDone, onRemove }: Props) {
  const [draft, setDraft] = useState("");
  const current = phases.findIndex((phase) => !phase.done);
  const position = phases.length === 0 ? 0 : current < 0 ? phases.length : current + 1;

  const add = () => {
    if (!draft.trim()) return;
    onAdd(draft);
    setDraft("");
  };

  return (
    <section aria-label="Roadmap" className="relative isolate overflow-hidden rounded-3xl shadow-[0_30px_60px_-40px_hsl(var(--brand-ink)/.6)]">
      <div className="rhoze-cover-wash absolute inset-0 -z-20" />
      {cover && <img src={cover} alt="" aria-hidden className="absolute inset-0 -z-20 h-full w-full scale-125 object-cover blur-3xl" />}
      <div className="absolute inset-0 -z-10 bg-brand-ink/45" />

      <div className="p-5 text-white md:p-6">
        <h2 className="font-display text-2xl tracking-tight">Roadmap</h2>
        <p className="mt-1 text-sm text-white/80">
          {loading ? "Loading phases." : phases.length ? `Phase ${position} of ${phases.length}` : "No phases yet"}
        </p>

        <ul className="mt-4 flex snap-x gap-3 overflow-x-auto pb-2">
          {phases.map((phase, index) => (
            <PhaseCard
              key={phase.id}
              phase={phase}
              index={index}
              editing={editing && phaseIsStored(phase)}
              canToggleDone={canToggleDone}
              canRemove={canRemove}
              busy={busy}
              onSave={onSave}
              onDone={onDone}
              onRemove={onRemove}
            />
          ))}
          {editing && (
            <li className="flex h-72 w-56 shrink-0 snap-start flex-col justify-end rounded-3xl border border-dashed border-white/50 bg-white/5 p-4 backdrop-blur-md">
              <label className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/80" htmlFor="new-phase">
                New phase
              </label>
              <input
                id="new-phase"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") add(); }}
                placeholder="Phase title"
                className="mt-2 h-10 w-full rounded-2xl border border-white/40 bg-white/15 px-3 text-sm text-white outline-none placeholder:text-white/60 focus:ring-2 focus:ring-white/70"
              />
              <button
                type="button"
                onClick={add}
                disabled={busy || !draft.trim()}
                className="mt-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-medium text-brand-ink disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Add phase
              </button>
            </li>
          )}
          {!editing && !loading && phases.length === 0 && (
            <li className="flex h-40 w-full items-center rounded-3xl border border-dashed border-white/40 px-5 text-sm text-white/80">
              The roadmap will show here once phases are added.
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function PhaseCard({ phase, index, editing, canToggleDone, canRemove, busy, onSave, onDone, onRemove }: {
  phase: WorkspacePhase;
  index: number;
  editing: boolean;
  canToggleDone: boolean;
  canRemove: boolean;
  busy: boolean;
  onSave: Props["onSave"];
  onDone: Props["onDone"];
  onRemove: Props["onRemove"];
}) {
  const [title, setTitle] = useState(phase.title);
  const [date, setDate] = useState(phase.date ?? "");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    setTitle(phase.title);
    setDate(phase.date ?? "");
  }, [phase.title, phase.date]);

  const commit = () => {
    const next = { title, date: date || null };
    if (!title.trim()) return setTitle(phase.title);
    if (next.title.trim() === phase.title && next.date === phase.date) return;
    onSave(phase, next);
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="relative flex h-72 w-56 shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-white/10 p-4 text-white ring-1 ring-white/45 backdrop-blur-md"
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand-ink/75 via-brand-ink/10 to-white/10" />
      {editing && canRemove && (
        <button
          type="button"
          aria-label={confirm ? `Remove ${phase.title} for good` : `Remove ${phase.title}`}
          disabled={busy}
          onClick={() => (confirm ? onRemove(phase) : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-brand-ink"
        >
          {confirm ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
        </button>
      )}
      <div className="relative">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/80">Phase {index + 1}</p>
        {editing ? (
          <>
            <input
              aria-label={`Phase ${index + 1} title`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              className="mt-1 h-9 w-full rounded-xl border border-white/40 bg-white/15 px-2 text-base font-medium text-white outline-none focus:ring-2 focus:ring-white/70"
            />
            <input
              type="date"
              aria-label={`Phase ${index + 1} date`}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              onBlur={commit}
              className="mt-2 h-9 w-full rounded-xl border border-white/40 bg-white/15 px-2 text-sm text-white outline-none [color-scheme:dark] focus:ring-2 focus:ring-white/70"
            />
          </>
        ) : (
          <>
            <h3 className="mt-1 line-clamp-3 text-lg font-medium leading-tight">{phase.title}</h3>
            {phase.note && <p className="mt-1 line-clamp-2 text-sm text-white/80">{phase.note}</p>}
            <p className="mt-1 text-sm text-white/85">{dateLabel(phase.date)}</p>
          </>
        )}
        {editing && canToggleDone ? (
          <button
            type="button"
            aria-pressed={phase.done}
            disabled={busy}
            onClick={() => onDone(phase, !phase.done)}
            className={`mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ${phase.done ? "bg-white text-brand-ink" : "bg-white/15 text-white ring-1 ring-white/50"}`}
          >
            <Check className="h-3.5 w-3.5" />
            {phase.done ? "Done" : "Mark done"}
          </button>
        ) : (
          <span className={`mt-3 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ${phase.done ? "bg-white text-brand-ink" : "bg-white/15 text-white ring-1 ring-white/50"}`}>
            {phase.done && <Check className="h-3.5 w-3.5" />}
            {phaseStatusLabel(phase.status)}
          </span>
        )}
      </div>
    </motion.li>
  );
}
