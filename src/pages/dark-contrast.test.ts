import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("dark mode contrast on the three live spots", () => {
  it("uses the light flat mark on the sign-in card in dark mode", () => {
    const auth = readFileSync("src/pages/AuthPage.tsx", "utf8");
    // The ink mark disappears on the dark tile. Dark mode swaps in the light file.
    expect(auth).toContain("/rz/rhozeland-mark-mono-light.png");
    expect(auth).toContain("/rz/rhozeland-mark-mono.png");
    expect(auth).toContain("theme === \"dark\"");
    expect(auth).toContain("function AuthMark");
  });

  it("gives reward cards and the People heading an ink class that remaps in dark mode", () => {
    const doors = readFileSync("src/components/pitch/DealDoors.tsx", "utf8");
    const flow = readFileSync("src/pages/PitchFlowPage.tsx", "utf8");
    // Without text-[#231F20], those labels inherit ink after the card fill turns dark.
    expect(doors).toContain("bg-[#F4F6F7] p-5 text-left text-[#231F20]");
    expect(doors).toContain('data-liquid-glass="off"');
    expect(flow).toContain("Made with Rhozeland");
    expect(flow).toContain("bg-white/75 p-4 text-[#231F20]");
    expect(flow).toContain('data-liquid-glass="off"');
  });

  it("keeps deal-page copy off the phone edge and puts an ink scrim behind hero text", () => {
    const room = readFileSync("src/components/pitch/DealRoom.tsx", "utf8");
    const story = readFileSync("src/components/pitch/PitchStory.tsx", "utf8");
    // The article gutter is what keeps Story and FAQ off the screen edge at 390px.
    expect(room).toContain("px-5 pb-20");
    // Imported drafts keep the long description off the film, on the solid panel under it.
    expect(room).toContain("importedDraftHero");
    expect(room).toContain("rz-hero-title-scrim");
    expect(room).toContain("rz-hero-copy-scrim");
    expect(story).toContain("rz-hero-copy-scrim");
    expect(room).not.toContain("via-[#231F20]/88");
    expect(room).toContain("hero.kind === \"video\"");
  });

  it("registers the imported draft fixture only on the dev server", () => {
    const routes = readFileSync("src/config/app-routes.tsx", "utf8");
    // Production must not mount the fake draft. The route sits behind the dev flag.
    expect(routes).toContain("import.meta.env.DEV ? [importedDraftFixtureRoute()]");
    expect(routes).toContain("imported-draft-fixture");
    expect(routes).not.toContain("import ImportedDraftFixturePage");
  });

  it("locks the USDC refund wallet after a pledge is created", () => {
    const sql = readFileSync("supabase/migrations/20270101120000_account_type_and_payer_wallet_lock.sql", "utf8");
    // The Dec 26 lock missed payer_wallet, the address a USDC refund goes back to.
    expect(sql).toContain("new.payer_wallet IS DISTINCT FROM old.payer_wallet");
    expect(sql).toContain("account_type");
  });
});
