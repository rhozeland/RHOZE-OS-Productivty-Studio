import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COIN_LAUNCH_ENABLED, COIN_PREVIEW_ENABLED, SEASON2_ENABLED } from "@/lib/feature-flags";
import { HANDOFF_DEMO } from "@/lib/handoff-demo";

describe("rhozeland connect", () => {
  it("keeps Season 2 and live coin launches off, and preview on", () => {
    expect(SEASON2_ENABLED).toBe(false);
    expect(COIN_LAUNCH_ENABLED).toBe(false);
    expect(COIN_PREVIEW_ENABLED).toBe(true);
  });

  it("receives the signed link on the server and writes a pitch with payments off", () => {
    const receive = readFileSync("supabase/functions/receive-rhozeland-handoff/index.ts", "utf8");
    expect(receive).toContain("email_confirmed_at");
    expect(receive).toContain("rhozeland_seller: false");
    expect(receive).toContain("handoff-export");
    expect(receive).toContain("mapHandoffImport");
    expect(receive).toContain("goal_cad: mapped.goal_cad");
    expect(receive).not.toContain("goal_cad: 1");
    const page = readFileSync("src/pages/HandoffPage.tsx", "utf8");
    expect(page).toContain('params.get("demo") === "1"');
    expect(page).toContain("receive-rhozeland-handoff");
    expect(page).not.toContain("handoff-export");
    expect(HANDOFF_DEMO.title).toBe("Rising Phoenix");
  });

  it("shows a sample tokenize preview without ownership language", () => {
    const page = readFileSync("src/pages/LaunchHelperPage.tsx", "utf8");
    expect(page).toContain("Preview. Coin launches are not open.");
    expect(page).not.toMatch(/ownership|upside|returns/i);
  });
});
