/**
 * Selection box for a canvas card: a crisp white outline, eight white square
 * resize handles and one orange diamond that sets the corner radius.
 */
import type { PointerEvent, SyntheticEvent } from "react";
import type { ResizeDir } from "@/lib/canvas-geometry";

const DIRS: ResizeDir[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const stop = (e: SyntheticEvent) => e.stopPropagation();

interface Props {
  onResizeStart?: (dir: ResizeDir, e: PointerEvent) => void;
  onRadiusStart?: (e: PointerEvent) => void;
}

const SelectionFrame = ({ onResizeStart, onRadiusStart }: Props) => (
  <div className="rz-sel">
    {onResizeStart && DIRS.map((dir) => (
      <span
        key={dir}
        className={`rz-sel-handle rz-sel-${dir}`}
        onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); onResizeStart(dir, e); }}
        onMouseDown={stop}
        onClick={stop}
      />
    ))}
    {onRadiusStart && (
      <span
        className="rz-sel-radius"
        title="Corner radius"
        onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); onRadiusStart(e); }}
        onMouseDown={stop}
        onClick={stop}
      />
    )}
  </div>
);

export default SelectionFrame;
