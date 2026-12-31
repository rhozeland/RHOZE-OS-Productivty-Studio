/**
 * One Pitch tab. Flow Mode is the swipe deck. Grid is the same pitches as a board.
 */
export function FlowViewToggle({
  view,
  onChange,
}: {
  view: "flow" | "grid";
  onChange: (view: "flow" | "grid") => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      {/* Ink at 72% stays readable on the off-white Projects page. */}
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/70">
        {view === "flow" ? "Flow Mode" : "Pitches"}
      </p>
      <div role="group" aria-label="Pitch view" className="rz-flow-glass flex rounded-full bg-white/80 p-1 shadow-sm ring-1 ring-white">
        {(["flow", "grid"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => onChange(key)}
            className={`h-11 rounded-full px-3 text-xs font-medium sm:h-8 ${view === key ? "bg-[#231F20] text-white" : "text-[#231F20]/70"}`}
          >
            {key === "flow" ? "Flow" : "Grid"}
          </button>
        ))}
      </div>
    </div>
  );
}
