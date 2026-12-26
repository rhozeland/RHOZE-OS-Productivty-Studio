import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("spectrum mesh", () => {
  it("uses the same Start a project colours as rhozeland.com", () => {
    const mesh = readFileSync("src/components/SpectrumMesh.tsx", "utf8");
    const app = readFileSync("src/App.tsx", "utf8");
    const css = readFileSync("src/index.css", "utf8");
    expect(mesh).toContain("vec3(.986, .989, .993)");
    expect(mesh).toContain("vec3(.690, .838, .918)");
    expect(mesh).toContain("vec3(.958, .910, .700)");
    expect(app).toContain("<SpectrumMesh />");
    expect(app).not.toContain("rhoze-living-blob");
    expect(css).toContain(".spectrum-bg");
    expect(css).not.toContain(".rhoze-living-wash");
    expect(readFileSync("src/pages/AuthPage.tsx", "utf8")).not.toContain("AuthProjectBackdrop");
  });
});
