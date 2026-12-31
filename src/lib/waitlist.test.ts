import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasJoinedWaitlist,
  hasSeenWaitlistReminder,
  hasSeenWaitlistWelcome,
  rememberWaitlistReminder,
  rememberWaitlistWelcome,
  saveWaitlist,
  hideWaitlistPill,
  skipWaitlistWelcome,
  WAITLIST_REMINDER_DELAY_MS,
  WAITLIST_REMINDER_KEY,
  WAITLIST_WELCOME_KEY,
} from "@/lib/waitlist";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

describe("saveWaitlist", () => {
  beforeEach(() => {
    mocks.insert.mockReset();
    mocks.from.mockReset();
    mocks.from.mockReturnValue({ insert: mocks.insert });
  });

  it("rejects an invalid email without calling the backend", async () => {
    const result = await saveWaitlist("not-an-email");

    expect(result).toEqual({ status: "error", note: "Enter a valid email." });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("treats an existing email as a successful signup", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "duplicate key" } });

    const result = await saveWaitlist("person@example.com");

    expect(result.status).toBe("done");
    expect(result.note).toMatch(/Q1 2027 Rhozeland event/);
  });

  it("returns a readable error when the request throws", async () => {
    mocks.insert.mockRejectedValue(new Error("Offline"));

    const result = await saveWaitlist("person@example.com");

    expect(result).toEqual({ status: "error", note: "We couldn't add that email. Try again." });
  });
});

describe("waitlist visit memory", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("reminds after 15 seconds of browsing", () => {
    expect(WAITLIST_REMINDER_DELAY_MS).toBe(15_000);
  });

  it("treats a joined visitor as no longer needing a reminder", () => {
    expect(hasJoinedWaitlist()).toBe(false);

    rememberWaitlistWelcome("joined");

    expect(hasJoinedWaitlist()).toBe(true);
    expect(hasSeenWaitlistWelcome()).toBe(true);
  });

  it("keeps a dismissed visitor eligible for the reminder", () => {
    rememberWaitlistWelcome("dismissed");

    expect(hasJoinedWaitlist()).toBe(false);
    expect(hasSeenWaitlistWelcome()).toBe(true);
  });

  it("records the reminder under its own key", () => {
    expect(hasSeenWaitlistReminder()).toBe(false);

    rememberWaitlistReminder();

    expect(hasSeenWaitlistReminder()).toBe(true);
    expect(window.localStorage.getItem(WAITLIST_REMINDER_KEY)).toBe("seen");
    expect(window.localStorage.getItem(WAITLIST_WELCOME_KEY)).toBeNull();
  });

  it("skips the welcome on scan-to-back and pledge return links", () => {
    expect(skipWaitlistWelcome("?back=1")).toBe(true);
    expect(skipWaitlistWelcome("pledge=1")).toBe(true);
    expect(skipWaitlistWelcome("?for=brands")).toBe(false);
  });

  it("skips the welcome when someone opens a pitch page directly", () => {
    expect(skipWaitlistWelcome("", "/pitch/cozal-live-run")).toBe(true);
    expect(skipWaitlistWelcome("", "/home")).toBe(false);
  });

  it("hides the floating waitlist pill on Home, where the card is already there", () => {
    expect(hideWaitlistPill("/home")).toBe(true);
    expect(hideWaitlistPill("/workspace")).toBe(false);
  });

  it("keeps the waitlist pill off Pitch, so Back this stays clear", () => {
    expect(hideWaitlistPill("/pitch")).toBe(true);
    expect(hideWaitlistPill("/pitch/cozal-live-run")).toBe(true);
  });
});
