import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("app canvas", () => {
  it("keeps the page on solid off-white", () => {
    const mesh = readFileSync("src/components/SpectrumMesh.tsx", "utf8");
    const app = readFileSync("src/App.tsx", "utf8");
    const css = readFileSync("src/index.css", "utf8");
    expect(mesh).toContain("spectrum-bg");
    expect(mesh).not.toContain("vec3(.690, .838, .918)");
    expect(app).toContain("<SpectrumMesh />");
    expect(app).not.toContain("rhoze-living-blob");
    expect(css).toContain(".spectrum-bg");
    expect(css).toContain("background: #F4F6F7");
    expect(css).not.toContain(".rhoze-living-wash");
    expect(readFileSync("src/pages/AuthPage.tsx", "utf8")).not.toContain("AuthProjectBackdrop");
  });
});
