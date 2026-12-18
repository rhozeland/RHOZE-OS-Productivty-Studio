import { afterEach, describe, expect, it } from "vitest";
import {
  pointerBorderAngle,
  startLiquidGlassPointer,
  updateLiquidGlassElements,
} from "./liquidGlassPointer";

function glassBox(width = 100, height = 40) {
  const el = document.createElement("div");
  el.className = "rhoze-gradient";
  document.body.appendChild(el);
  el.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON() {
        return {};
      },
    }) as DOMRect;
  return el;
}

describe("liquid glass pointer", () => {
  const created: HTMLElement[] = [];
  afterEach(() => {
    created.splice(0).forEach((el) => el.remove());
  });

  it("points the border angle at the cursor", () => {
    expect(pointerBorderAngle(50, 20, 200, 20)).toBeCloseTo(90, 4);
  });

  it("eases the spotlight toward the pointer and rests when the pointer is far", () => {
    const el = glassBox();
    created.push(el);

    updateLiquidGlassElements([el], { x: 10, y: 10, engaged: true }, 1, 1000);
    expect(el.style.getPropertyValue("--mx")).toBe("10.00%");
    expect(el.style.getPropertyValue("--pointer-active")).toBe("1.000");

    updateLiquidGlassElements([el], { x: 80, y: 10, engaged: true }, 0.5, 1200);
    expect(el.style.getPropertyValue("--mx")).toBe("45.00%");
    expect(el.style.getPropertyValue("--border-angle")).toMatch(/deg$/);

    updateLiquidGlassElements([el], { x: 900, y: 900, engaged: true }, 1, 1400);
    expect(el.style.getPropertyValue("--pointer-active")).toBe("0.000");
  });

  it("shares one tracker across mounts", () => {
    const stopA = startLiquidGlassPointer();
    const stopB = startLiquidGlassPointer();
    stopA();
    expect(document.querySelector(".rhoze-gradient")).toBeNull();
    stopB();
  });
});
