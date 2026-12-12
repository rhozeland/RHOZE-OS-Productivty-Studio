import { describe, expect, it } from "vitest";
import { dragRadius, resizeRect } from "@/lib/canvas-geometry";

const start = { x: 100, y: 100, w: 240, h: 160 };

describe("resizeRect", () => {
  it("grows from the bottom-right corner without moving the card", () => {
    expect(resizeRect("se", start, 40, 20)).toEqual({ x: 100, y: 100, w: 280, h: 180 });
  });
  it("keeps the opposite edge in place when dragging the top-left corner", () => {
    expect(resizeRect("nw", start, -40, -20)).toEqual({ x: 60, y: 80, w: 280, h: 180 });
  });
  it("stops at the minimum size and holds the far edge", () => {
    expect(resizeRect("w", start, 500, 0)).toEqual({ x: 260, y: 100, w: 80, h: 160 });
  });
  it("changes only one axis from an edge handle", () => {
    expect(resizeRect("s", start, 99, 30)).toEqual({ x: 100, y: 100, w: 240, h: 190 });
  });
});

describe("dragRadius", () => {
  it("never goes below zero or past a full pill", () => {
    expect(dragRadius(12, -100, -100, 240, 160)).toBe(0);
    expect(dragRadius(12, 400, 400, 240, 160)).toBe(80);
    expect(dragRadius(12, 10, 10, 240, 160)).toBe(22);
  });
});
