import { describe, expect, it } from "vitest";
import { supportPanelState, supportShowsBackThis } from "@/lib/support-panel";

describe("support panel states", () => {
  it("maps the five supporter states", () => {
    expect(supportPanelState({ hasCoin: true, wallet: "disconnected", holdsCoin: false })).toBe(1);
    expect(supportPanelState({ hasCoin: false, wallet: "disconnected", holdsCoin: false })).toBe(2);
    expect(supportPanelState({ hasCoin: true, wallet: "connected", holdsCoin: false })).toBe(3);
    expect(supportPanelState({ hasCoin: true, wallet: "connected", holdsCoin: true })).toBe(4);
    expect(supportPanelState({ hasCoin: true, wallet: "error", holdsCoin: false })).toBe(5);
    expect(supportPanelState({ hasCoin: false, wallet: "error", holdsCoin: false })).toBe(5);
  });

  it("offers Back this before a wallet is required", () => {
    expect(supportShowsBackThis(1)).toBe(true);
    expect(supportShowsBackThis(2)).toBe(true);
    expect(supportShowsBackThis(3)).toBe(false);
    expect(supportShowsBackThis(4)).toBe(false);
  });
});