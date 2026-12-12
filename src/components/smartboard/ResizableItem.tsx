import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import SelectionFrame from "@/components/canvas/SelectionFrame";
import { dragRadius, resizeRect, trackPointer, type ResizeDir } from "@/lib/canvas-geometry";

interface ResizableItemProps {
  itemId: string;
  initialWidth: number | null;
  initialHeight: number | null;
  editMode: boolean;
  children: React.ReactNode;
  className?: string;
  /** Shows the selection box and the liquid-glass treatment. */
  selected?: boolean;
  /** Resize and corner-radius handles appear only for someone who may edit the item. */
  canEdit?: boolean;
  onSelect?: () => void;
  /** Optional colour wash over the card. */
  tint?: string;
}

const ResizableItem = ({
  itemId, initialWidth, initialHeight, editMode, children, className = "",
  selected = false, canEdit = false, onSelect, tint,
}: ResizableItemProps) => {
  const [size, setSize] = useState({ width: initialWidth || 0, height: initialHeight || 0 });
  // Corner radius has no column on board items, so it lives for this visit only.
  const [radius, setRadius] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasCustomSize = size.width > 0 && size.height > 0;

  const onResizeStart = (dir: ResizeDir, e: React.PointerEvent | React.MouseEvent) => {
    const node = containerRef.current;
    if (!node) return;
    const box = node.getBoundingClientRect();
    const start = { x: 0, y: 0, w: box.width, h: box.height };
    const next = (dx: number, dy: number) => {
      const r = resizeRect(dir, start, dx, dy, 120, 80);
      return { width: Math.round(r.w), height: Math.round(r.h) };
    };
    trackPointer(
      e,
      (dx, dy) => {
        const s = next(dx, dy);
        node.style.width = `${s.width}px`; node.style.height = `${s.height}px`;
      },
      async (dx, dy) => {
        const s = next(dx, dy);
        setSize(s);
        await supabase.from("smartboard_items").update({ item_width: s.width, item_height: s.height }).eq("id", itemId);
      },
    );
  };

  const onRadiusStart = (e: React.PointerEvent) => {
    const node = containerRef.current;
    const inner = node?.firstElementChild as HTMLElement | null;
    if (!node || !inner) return;
    const startRadius = radius ?? (parseFloat(getComputedStyle(inner).borderTopLeftRadius) || 0);
    const next = (dx: number, dy: number) => dragRadius(startRadius, dx, dy, node.offsetWidth, node.offsetHeight);
    trackPointer(e, (dx, dy) => { inner.style.borderRadius = `${next(dx, dy)}px`; }, (dx, dy) => setRadius(next(dx, dy)));
  };

  return (
    <div
      ref={containerRef}
      className="relative"
      style={hasCustomSize ? { width: size.width, height: size.height } : undefined}
      onClick={onSelect ? (e) => { e.stopPropagation(); onSelect(); } : undefined}
    >
      <div
        className={`${className} ${hasCustomSize ? "h-full" : ""} ${selected ? "rz-liquid" : ""}`}
        style={{
          borderRadius: radius ?? undefined,
          backgroundImage: tint ? `linear-gradient(0deg, ${tint}33, ${tint}33)` : undefined,
        }}
      >
        {children}
        {editMode && !selected && (
          <div
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onResizeStart("se", e); }}
            className="absolute right-0 bottom-0 z-20 flex h-5 w-5 cursor-se-resize items-end justify-end opacity-0 transition-opacity group-hover:opacity-100"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" className="text-primary">
              <path d="M11 1v10H1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
      {selected && (
        <SelectionFrame
          onResizeStart={canEdit ? onResizeStart : undefined}
          onRadiusStart={canEdit ? onRadiusStart : undefined}
        />
      )}
    </div>
  );
};

export default ResizableItem;
