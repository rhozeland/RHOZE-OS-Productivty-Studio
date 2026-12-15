/**
 * A quiet phase track. Filled segments are delivered or verified.
 */
import { milestoneProgress, type MilestoneLike } from "@/lib/pitch-milestones";

export function MilestoneBar({ milestones, light = false }: { milestones: MilestoneLike[]; light?: boolean }) {
  const ordered = milestones.slice().sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const progress = milestoneProgress(ordered);
  if (progress.total === 0) return null;
  const ink = light ? "text-white/80" : "text-muted-foreground";
  return (
    <div>
      <p className={`text-[11px] font-medium uppercase tracking-[0.16em] ${ink}`}>
        {progress.delivered} of {progress.total}
      </p>
      <ol className="mt-3 grid gap-3" style={{ gridTemplateColumns: `repeat(${ordered.length}, minmax(0, 1fr))` }}>
        {ordered.map((item) => {
          const done = item.status === "delivered" || item.status === "verified";
          const current = item.status === "in_progress";
          return (
            <li key={`${item.phase}-${item.title}`}>
              <span
                className={`block h-[3px] rounded-full ${done ? "bg-[#70CDA9]" : current ? "bg-[#F24CAE]" : light ? "bg-white/30" : "bg-[#231F20]/12"}`}
              />
              <span className={`mt-2 block text-[11px] leading-tight tracking-wide ${ink}`}>{item.phase}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
