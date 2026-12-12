/**
 * CanvasCard — polymorphic renderer for a canvas node.
 *
 * Handles drag (freeform x/y within its lane), shift-click multi-select,
 * hover controls, and inline editing for sticky notes.
 */
import { useRef, useState } from "react";
import { Music4, Image as ImageIcon, StickyNote, Milestone, FileText, GripVertical } from "lucide-react";
import type { CanvasCard as CanvasCardT, CanvasLane } from "@/hooks/useCanvasCards";
import { dragRadius, resizeRect, trackPointer, type Rect, type ResizeDir } from "@/lib/canvas-geometry";
import RemoveButton from "@/components/RemoveButton";
import SelectionFrame from "./SelectionFrame";

interface Props {
  card: CanvasCardT;
  selected: boolean;
  onSelect: (id: string, additive: boolean) => void;
  onCommitMove: (id: string, x: number, y: number, lane?: CanvasLane) => void;
  onResize: (id: string, rect: Rect) => void;
  onEditPayload: (id: string, patch: Record<string, any>) => void;
  onDelete: (id: string) => void;
}

const KIND_META: Record<string, { Icon: any; label: string; tint: string }> = {
  media:       { Icon: Music4,       label: "Media",       tint: "text-brand-pink" },
  milestone:   { Icon: Milestone,    label: "Milestone",   tint: "text-brand-orange" },
  moodboard:   { Icon: ImageIcon,    label: "SmartBoard",  tint: "text-brand-yellow" },
  sticky:      { Icon: StickyNote,   label: "Note",        tint: "text-brand-mint" },
  contract:    { Icon: FileText,     label: "Contract",    tint: "text-brand-pink" },
  deliverable: { Icon: FileText,     label: "Deliverable", tint: "text-brand-sky" },
};

const NO_DRAG = "textarea, input, button, a, audio, video, select";

export const CanvasCard = ({
  card, selected, onSelect, onCommitMove, onResize, onEditPayload, onDelete,
}: Props) => {
  const meta = KIND_META[card.kind];
  const Icon = meta.Icon;
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const radius = typeof card.payload.radius === "number" ? card.payload.radius : 12;
  const tint: string | undefined = card.payload.color || undefined;

  // The card follows the pointer through a GPU transform only; React state
  // and the database hear about the new position once, on release.
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(card.id, e.shiftKey);
    const node = ref.current;
    if (!node || (e.target as HTMLElement).closest(NO_DRAG)) return;
    node.style.willChange = "transform";
    node.style.zIndex = "50";
    trackPointer(
      e,
      (dx, dy) => { node.style.transform = `translate3d(${dx}px, ${dy}px, 0)`; },
      (dx, dy, ev) => {
        const moved = Math.abs(dx) + Math.abs(dy) > 2;
        const box = node.getBoundingClientRect();
        node.style.transform = "";
        node.style.willChange = "";
        node.style.zIndex = "";
        if (!moved) return;
        const laneBody = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .find((el) => (el as HTMLElement).dataset?.laneBody) as HTMLElement | undefined;
        const lane = laneBody?.dataset.laneBody as CanvasLane | undefined;
        if (laneBody && lane && lane !== card.lane) {
          const target = laneBody.getBoundingClientRect();
          onCommitMove(card.id, Math.max(0, box.left - target.left), Math.max(0, box.top - target.top), lane);
        } else {
          onCommitMove(card.id, Math.max(0, card.x + dx), Math.max(0, card.y + dy));
        }
      },
    );
  };

  const onResizeStart = (dir: ResizeDir, e: React.PointerEvent) => {
    const node = ref.current;
    if (!node) return;
    const start: Rect = { x: card.x, y: card.y, w: node.offsetWidth, h: node.offsetHeight };
    const apply = (dx: number, dy: number) => {
      const r = resizeRect(dir, start, dx, dy, 140, 80);
      node.style.left = `${r.x}px`; node.style.top = `${r.y}px`;
      node.style.width = `${r.w}px`; node.style.minHeight = `${r.h}px`;
      return r;
    };
    trackPointer(e, apply, (dx, dy) => {
      const r = apply(dx, dy);
      onResize(card.id, { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
    });
  };

  const onRadiusStart = (e: React.PointerEvent) => {
    const node = ref.current;
    if (!node) return;
    const next = (dx: number, dy: number) => dragRadius(radius, dx, dy, node.offsetWidth, node.offsetHeight);
    trackPointer(
      e,
      (dx, dy) => { node.style.borderRadius = `${next(dx, dy)}px`; },
      (dx, dy) => onEditPayload(card.id, { radius: next(dx, dy) }),
    );
  };

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onClick={(e) => e.stopPropagation()}
      className={`group absolute border shadow-sm select-none touch-none cursor-grab active:cursor-grabbing transition-[box-shadow,border-color] ${
        selected ? "rz-liquid z-20" : "border-border/70 hover:border-foreground/40"
      }`}
      style={{
        left: card.x, top: card.y, width: card.w, minHeight: card.h, borderRadius: radius,
        background: tint
          ? `linear-gradient(0deg, ${tint}33, ${tint}33), hsl(var(--card) / ${selected ? 0.62 : 0.92})`
          : selected ? undefined : "hsl(var(--card))",
      }}
    >
      {selected && <SelectionFrame onResizeStart={onResizeStart} onRadiusStart={onRadiusStart} />}
      <div className="relative z-10 flex items-center gap-1.5 px-2 py-1.5 border-b border-border/60">
        <GripVertical className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <Icon className={`h-3.5 w-3.5 ${meta.tint}`} />
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground flex-1">{meta.label}</span>
        <RemoveButton
          onRemove={() => onDelete(card.id)}
          label="Remove card"
          className="h-6 w-6 opacity-0 shadow-none group-hover:opacity-100 focus-visible:opacity-100"
        />
      </div>

      <div className="relative z-10 p-2.5 text-sm">
        {card.kind === "media" && (
          <div className="space-y-1.5">
            {card.payload.thumbnail_url && (
              <img src={card.payload.thumbnail_url} alt="" draggable={false} className="w-full h-24 object-cover rounded-md" />
            )}
            {!card.payload.thumbnail_url && card.payload.mime?.startsWith("audio/") && (
              <div className="w-full h-16 rounded-md bg-gradient-to-br from-brand-pink/20 via-brand-sky/20 to-brand-orange/20 flex items-center justify-center">
                <Music4 className="h-6 w-6 text-foreground/60" />
              </div>
            )}
            <p className="text-xs text-foreground truncate">{card.payload.name ?? "Untitled"}</p>
            {card.payload.url && card.payload.mime?.startsWith("audio/") && (
              <audio src={card.payload.url} controls className="w-full h-8" />
            )}
          </div>
        )}

        {card.kind === "sticky" && (
          editing ? (
            <textarea
              autoFocus
              defaultValue={card.payload.text ?? ""}
              onBlur={(e) => { onEditPayload(card.id, { text: e.target.value }); setEditing(false); }}
              className="w-full min-h-[80px] resize-none bg-transparent text-sm focus:outline-none"
            />
          ) : (
            <p
              className="text-sm text-foreground whitespace-pre-wrap min-h-[60px]"
              onDoubleClick={() => setEditing(true)}
            >
              {card.payload.text || <span className="text-muted-foreground/60">Double-click to edit</span>}
            </p>
          )
        )}

        {card.kind === "moodboard" && card.payload.title && (
          <p className="mb-1.5 text-xs text-foreground truncate">{card.payload.title}</p>
        )}
        {card.kind === "moodboard" && (
          card.payload.url ? (
            <img src={card.payload.url} alt="" draggable={false} className="w-full rounded-md object-cover" />
          ) : (
            <div className="h-20 rounded-md border border-dashed border-border grid place-items-center text-xs text-muted-foreground">
              No image
            </div>
          )
        )}

        {card.kind === "milestone" && (
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">{card.payload.title ?? "Milestone"}</p>
            {card.payload.phase && (
              <span className="inline-block text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                {String(card.payload.phase).replace(/_/g, " ")}
              </span>
            )}
            {card.payload.description && (
              <p className="text-[11px] text-muted-foreground line-clamp-3">{card.payload.description}</p>
            )}
          </div>
        )}

        {(card.kind === "contract" || card.kind === "deliverable") && (
          <div className="text-xs text-muted-foreground">
            {card.payload.title ?? meta.label} — link me from the workspace.
          </div>
        )}
      </div>
    </div>
  );
};
