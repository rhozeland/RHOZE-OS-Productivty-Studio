/**
 * Curved gallery. Drag follows the pointer. It never auto-advances.
 */
import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

export type RailItem = { src: string; alt: string; cap: string };

export function RzRail({ items, label, wide = false }: { items: RailItem[]; label: string; wide?: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const drag = useRef<{ x: number; start: number } | null>(null);
  useRailPaint(rail, pos, items.length, wide);
  const idx = Math.round(((pos % items.length) + items.length) % items.length);

  return (
    <div className={`rail-block${wide ? " rail-wide" : ""}`}>
      <div
        className="rail"
        tabIndex={0}
        aria-label={label}
        ref={rail}
        style={{ ["--pitch" as string]: wide ? "340px" : "300px" }}
        onKeyDown={(e) => moveRailKey(e, pos, setPos)}
        onPointerDown={(e) => { drag.current = { x: e.clientX, start: pos }; }}
        onPointerMove={(e) => dragRail(e, drag.current, setPos)}
        onPointerUp={() => endRailDrag(drag, pos, setPos)}
      >
        {items.map((item) => (
          <div className="rail-card" data-cap={item.cap} key={item.src}>
            <img src={item.src} alt={item.alt} />
          </div>
        ))}
      </div>
      <RailControls cap={items[idx]?.cap} onPrev={() => setPos(Math.round(pos) - 1)} onNext={() => setPos(Math.round(pos) + 1)} />
    </div>
  );
}

function useRailPaint(rail: RefObject<HTMLDivElement | null>, pos: number, count: number, wide: boolean) {
  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    paintRail(node, pos, count, wide);
  }, [rail, pos, count, wide]);
}

function paintRail(node: HTMLDivElement, pos: number, count: number, wide: boolean) {
  const pitch = parseFloat(getComputedStyle(node).getPropertyValue("--pitch")) || 300;
  const cards = [...node.querySelectorAll<HTMLElement>(".rail-card")];
  cards.forEach((card, i) => placeCard(card, cardOffset(i, pos, count), pitch, wide));
}

function cardOffset(index: number, pos: number, count: number) {
  let d = index - pos;
  d = ((d % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

function placeCard(card: HTMLElement, d: number, pitch: number, wide: boolean) {
  const ad = Math.abs(d);
  card.style.transform = `translate(-50%,-50%) translate(${d * pitch}px,${16 * d * d}px) scale(${1 / (1 + 0.12 * d * d)})`;
  card.style.opacity = cardOpacity(ad, wide);
  card.style.zIndex = String(100 - Math.round(ad * 10));
}

function cardOpacity(distance: number, wide: boolean) {
  const lim = wide ? 2.6 : 1.5;
  if (distance > lim + 0.5) return "0";
  if (distance > lim) return String(1 - (distance - lim) / 0.5);
  return "1";
}

function moveRailKey(event: { key: string; preventDefault: () => void }, pos: number, setPos: (value: number) => void) {
  if (event.key === "ArrowRight") { setPos(Math.round(pos) + 1); event.preventDefault(); }
  if (event.key === "ArrowLeft") { setPos(Math.round(pos) - 1); event.preventDefault(); }
}

function dragRail(event: PointerEvent<HTMLDivElement>, drag: { x: number; start: number } | null, setPos: (value: number) => void) {
  if (!drag) return;
  const pitch = parseFloat(getComputedStyle(event.currentTarget).getPropertyValue("--pitch")) || 300;
  setPos(drag.start - (event.clientX - drag.x) / pitch);
}

function endRailDrag(drag: { current: { x: number; start: number } | null }, pos: number, setPos: (value: number) => void) {
  if (!drag.current) return;
  setPos(Math.round(pos));
  drag.current = null;
}

function RailControls({ cap, onPrev, onNext }: { cap?: string; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="rail-ctl">
      <button className="iconbtn" type="button" aria-label="Previous image" onClick={onPrev}>
        <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <span className="rail-cap small">{cap}</span>
      <button className="iconbtn" type="button" aria-label="Next image" onClick={onNext}>
        <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </div>
  );
}
