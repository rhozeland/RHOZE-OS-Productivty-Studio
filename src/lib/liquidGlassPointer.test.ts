import { afterEach, describe, expect, it } from "vitest";
import {
  collectLiquidGlassElements,
  liquidControlTone,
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

  it("classifies light glass and ink fills", () => {
    expect(liquidControlTone("rounded-full bg-white/45 text-[#231F20]")).toBe("glass");
    expect(liquidControlTone("rounded-full bg-[#231F20] text-white")).toBe("ink");
    expect(liquidControlTone("rhoze-liquid-btn bg-primary text-primary-foreground")).toBe("ink");
    expect(liquidControlTone("rhoze-liquid-btn bg-primary text-primary-foreground", true)).toBe("glass");
    expect(liquidControlTone("underline")).toBe("unknown");
  });

  it("tracks styled buttons, link pills, and tabs, and skips wrappers", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    created.push(root);

    const light = document.createElement("button");
    light.className = "rounded-full border bg-white/45 px-4 text-[#231F20]";
    const ink = document.createElement("button");
    ink.className = "rounded-full bg-[#231F20] px-4 text-white";
    const bare = document.createElement("button");
    bare.className = "underline";
    const disabled = document.createElement("button");
    disabled.className = "rounded-full bg-primary px-4";
    disabled.disabled = true;
    const optedOut = document.createElement("button");
    optedOut.className = "rounded-full bg-white px-3";
    optedOut.dataset.liquidGlass = "off";
    const tab = document.createElement("button");
    tab.className = "rhoze-liquid-btn rounded-sm px-3";
    tab.setAttribute("role", "tab");
    const pill = document.createElement("a");
    pill.className = "inline-flex h-9 items-center rounded-full bg-foreground px-3 text-background";
    const nav = document.createElement("a");
    nav.className = "flex items-center rounded-full text-[#231F20] hover:bg-white/55";
    const dock = document.createElement("div");
    dock.className = "rhoze-glass-dock rhoze-glass-interactive";
    const checkbox = document.createElement("button");
    checkbox.className = "h-4 w-4 rounded-sm border border-primary";
    checkbox.setAttribute("role", "checkbox");

    root.append(light, ink, bare, disabled, optedOut, tab, pill, nav, dock, checkbox);

    const nodes = collectLiquidGlassElements(root);
    expect(nodes).toEqual(expect.arrayContaining([light, ink, tab, pill, dock, checkbox]));
    expect(nodes).not.toContain(bare);
    expect(nodes).not.toContain(disabled);
    expect(nodes).not.toContain(optedOut);
    expect(nodes).not.toContain(nav);

    expect(light.dataset.liquidGlass).toBe("on");
    expect(light.dataset.liquidTone).toBe("glass");
    expect(ink.dataset.liquidTone).toBe("ink");
    expect(pill.dataset.liquidTone).toBe("ink");
    expect(dock.dataset.liquidGlass).toBeUndefined();
    expect(checkbox.dataset.liquidKeep).toBe("native");
    expect(optedOut.dataset.liquidGlass).toBe("off");

    const box = (el: HTMLElement) => {
      el.getBoundingClientRect = () =>
        ({
          x: 0, y: 0, left: 0, top: 0, right: 120, bottom: 40, width: 120, height: 40, toJSON() { return {}; },
        }) as DOMRect;
    };
    box(light);
    box(ink);
    updateLiquidGlassElements([light, ink], { x: 12, y: 8, engaged: true }, 1, 1000);
    expect(light.style.getPropertyValue("--pointer-active")).toBe("1.000");
    expect(ink.style.getPropertyValue("--mx")).toMatch(/%$/);
    expect(ink.style.getPropertyValue("--my")).toMatch(/%$/);
  });
});
