/**
 * CanvasBoard — 4-lane structured board that hosts CanvasCards on the
 * dotted canvas. Handles OS drag-drop uploads, lane targeting, card
 * selection and the slide-in inspector for the selected card.
 */
import { useCallback, useState } from "react";
import { LANES, type CanvasCard as CanvasCardT, type CanvasLane } from "@/hooks/useCanvasCards";
import type { Rect } from "@/lib/canvas-geometry";
import { CanvasCard } from "./CanvasCard";
import CanvasInspector from "./CanvasInspector";

interface Props {
  cards: CanvasCardT[];
  selectedIds: Set<string>;
  onSelectionChange: (ids: Set<string>) => void;
  onCommitMove: (id: string, x: number, y: number, lane?: CanvasLane) => void;
  onResizeCard: (id: string, rect: Rect) => void;
  onEditPayload: (id: string, patch: Record<string, any>) => void;
  onDelete: (id: string) => void;
  onDropFiles: (files: File[], lane: CanvasLane, x: number, y: number) => void;
}

/** Which payload keys the inspector's Title and Text fields edit, per card kind. */
const FIELDS: Record<string, { title?: string; text?: string }> = {
  media: { title: "name" },
  milestone: { title: "title", text: "description" },
  moodboard: { title: "title" },
  sticky: { text: "text" },
  contract: { title: "title" },
  deliverable: { title: "title" },
};

const CanvasBoard = ({
  cards, selectedIds, onSelectionChange, onCommitMove, onResizeCard,
  onEditPayload, onDelete, onDropFiles,
}: Props) => {
  const [dragOverLane, setDragOverLane] = useState<CanvasLane | null>(null);

  const handleSelect = (id: string, additive: boolean) => {
    if (!additive) { if (!(selectedIds.size === 1 && selectedIds.has(id))) onSelectionChange(new Set([id])); return; }
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    onSelectionChange(next);
  };

  const clearSelection = useCallback(() => onSelectionChange(new Set()), [onSelectionChange]);

  const inspected = selectedIds.size === 1 ? cards.find((c) => selectedIds.has(c.id)) : undefined;
  const fields = inspected ? FIELDS[inspected.kind] ?? {} : {};

  return (
    <div className="rz-canvas flex-1 min-h-0" onClick={clearSelection}>
      <div className="rz-canvas-glow" aria-hidden />
      <div className="absolute inset-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 p-4 pb-28 overflow-auto">
        {LANES.map((lane) => {
          const laneCards = cards.filter((c) => c.lane === lane.id);
          const isOver = dragOverLane === lane.id;
          return (
            <div
              key={lane.id}
              className={`relative rounded-3xl border transition-colors min-h-[70vh] ${
                isOver ? "border-foreground/50 bg-card/50" : "border-border/60 bg-card/25"
              }`}
              onDragOver={(e) => { e.preventDefault(); setDragOverLane(lane.id); }}
              onDragLeave={() => setDragOverLane((cur) => (cur === lane.id ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverLane(null);
                const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                const x = Math.max(8, e.clientX - rect.left - 120);
                const y = Math.max(40, e.clientY - rect.top - 40);
                const files = Array.from(e.dataTransfer.files ?? []);
                if (files.length) onDropFiles(files, lane.id, x, y);
              }}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-2.5 border-b border-border/40">
                <p className="text-xs font-medium uppercase tracking-wider text-foreground">{lane.label}</p>
                <span className="text-[10px] tabular-nums text-muted-foreground">{laneCards.length}</span>
              </div>
              <div className="relative min-h-[60vh]" data-lane-body={lane.id}>
                {laneCards.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <p className="text-[11px] text-muted-foreground/70">Drop content here</p>
                  </div>
                )}
                {laneCards.map((card) => (
                  <CanvasCard
                    key={card.id}
                    card={card}
                    selected={selectedIds.has(card.id)}
                    onSelect={handleSelect}
                    onCommitMove={onCommitMove}
                    onResize={onResizeCard}
                    onEditPayload={onEditPayload}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <CanvasInspector
        targetId={inspected?.id ?? null}
        label={inspected ? inspected.kind === "sticky" ? "Note" : inspected.kind === "moodboard" ? "SmartBoard" : inspected.kind : undefined}
        title={fields.title ? inspected?.payload[fields.title] ?? "" : undefined}
        text={fields.text ? inspected?.payload[fields.text] ?? "" : undefined}
        color={inspected ? inspected.payload.color ?? "" : undefined}
        onChange={(patch) => {
          if (!inspected) return;
          const next: Record<string, any> = {};
          if (patch.title !== undefined && fields.title) next[fields.title] = patch.title;
          if (patch.text !== undefined && fields.text) next[fields.text] = patch.text;
          if (patch.color !== undefined) next.color = patch.color;
          onEditPayload(inspected.id, next);
        }}
        onClose={clearSelection}
        className="absolute bottom-24 right-3 top-3"
      />
    </div>
  );
};

export default CanvasBoard;
