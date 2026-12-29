import { supabase } from "@/integrations/supabase/client";

export type WaitStatus = "idle" | "busy" | "done" | "error";
export type WaitlistWelcomeState = "dismissed" | "joined";

export const WAITLIST_WELCOME_KEY = "rhozeos.waitlist-welcome.v1";
export const WAITLIST_REMINDER_KEY = "rhozeos.waitlist-reminder.v1";
export const WAITLIST_REMINDER_DELAY_MS = 15_000;
export const WAITLIST_EVENT_LINE = "Join for the Q1 2027 Rhozeland event. The date and venue will be posted when they are set.";
export const WAITLIST_SUCCESS_NOTE = "You're on the list. We'll write when the Q1 2027 Rhozeland event is announced.";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function duplicateWaitlist(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "23505") return true;
  return `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase().includes("duplicate");
}

export async function saveWaitlist(email: string): Promise<{ status: WaitStatus; note: string }> {
  const clean = email.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 254 || !EMAIL_RE.test(clean)) {
    return { status: "error", note: "Enter a valid email." };
  }

  try {
    const { error } = await supabase.from("waitlist").insert({ email: clean });
    if (error && !duplicateWaitlist(error)) {
      return { status: "error", note: "We couldn't add that email. Try again." };
    }
    return { status: "done", note: WAITLIST_SUCCESS_NOTE };
  } catch {
    return { status: "error", note: "We couldn't add that email. Try again." };
  }
}

/** A scan-to-back visit, or a direct pitch link, should open the work, not the waitlist welcome. */
export function skipWaitlistWelcome(search: string, pathname = ""): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("back") === "1" || params.get("pledge") === "1") return true;
  return pathname.startsWith("/pitch/");
}

/** Home already has a waitlist card. Pitch pages stay about backing, so the pill stays off those too. */
export function hideWaitlistPill(pathname: string): boolean {
  return pathname === "/home" || pathname === "/pitch" || pathname.startsWith("/pitch/");
}

export function hasSeenWaitlistWelcome(): boolean {
  try {
    return window.localStorage.getItem(WAITLIST_WELCOME_KEY) !== null;
  } catch {
    return false;
  }
}

export function rememberWaitlistWelcome(state: WaitlistWelcomeState): void {
  try {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, state);
  } catch {
    // The welcome can still be dismissed for this visit when storage is unavailable.
  }
}

export function hasJoinedWaitlist(): boolean {
  try {
    return window.localStorage.getItem(WAITLIST_WELCOME_KEY) === "joined";
  } catch {
    return false;
  }
}

export function hasSeenWaitlistReminder(): boolean {
  try {
    return window.localStorage.getItem(WAITLIST_REMINDER_KEY) !== null;
  } catch {
    return false;
  }
}

export function rememberWaitlistReminder(): void {
  try {
    window.localStorage.setItem(WAITLIST_REMINDER_KEY, "seen");
  } catch {
    // The reminder can still be dismissed for this visit when storage is unavailable.
  }
}
