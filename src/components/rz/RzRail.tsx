/**
 * Curved gallery. Drag follows the pointer. It never auto-advances.
 */
import { useEffect, useRef, useState } from "react";

export type RailItem = { src: string; alt: string; cap: string };

export function RzRail({ items, label, wide = false }: { items: RailItem[]; label: string; wide?: boolean }) {
  const rail = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const n = items.length;

  const go = (next: number) => setPos(next);

  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    const pitch = () => parseFloat(getComputedStyle(node).getPropertyValue("--pitch")) || 300;
    const cards = [...node.querySelectorAll<HTMLElement>(".rail-card")];
    cards.forEach((card, i) => {
      let d = i - pos;
      d = ((d % n) + n) % n;
      if (d > n / 2) d -= n;
      const ad = Math.abs(d);
      const x = d * pitch();
      const y = 16 * d * d;
      const s = 1 / (1 + 0.12 * d * d);
      card.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${s})`;
      const lim = wide ? 2.6 : 1.5;
      card.style.opacity = ad > lim + 0.5 ? "0" : ad > lim ? String(1 - (ad - lim) / 0.5) : "1";
      card.style.zIndex = String(100 - Math.round(ad * 10));
    });
  }, [pos, n, wide]);

  const idx = Math.round(((pos % n) + n) % n);

  return (
    <div className={`rail-block${wide ? " rail-wide" : ""}`}>
      <div
        className="rail"
        tabIndex={0}
        aria-label={label}
        ref={rail}
        style={{ ["--pitch" as string]: wide ? "340px" : "300px" }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { go(Math.round(pos) + 1); e.preventDefault(); }
          if (e.key === "ArrowLeft") { go(Math.round(pos) - 1); e.preventDefault(); }
        }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, start: pos }; }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const pitch = parseFloat(getComputedStyle(e.currentTarget).getPropertyValue("--pitch")) || 300;
          setPos(drag.current.start - (e.clientX - drag.current.x) / pitch);
        }}
        onPointerUp={() => {
          if (!drag.current) return;
          setPos(Math.round(pos));
          drag.current = null;
        }}
      >
        {items.map((item) => (
          <div className="rail-card" data-cap={item.cap} key={item.src}>
            <img src={item.src} alt={item.alt} />
          </div>
        ))}
      </div>
      <div className="rail-ctl">
        <button className="iconbtn" type="button" aria-label="Previous image" onClick={() => go(Math.round(pos) - 1)}>
          <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span className="rail-cap small">{items[idx]?.cap}</span>
        <button className="iconbtn" type="button" aria-label="Next image" onClick={() => go(Math.round(pos) + 1)}>
          <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
    </div>
  );
}
