import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import WaitlistWelcomeDialog from "@/components/waitlist/WaitlistWelcomeDialog";
import { WAITLIST_REMINDER_KEY, WAITLIST_WELCOME_KEY } from "@/lib/waitlist";

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null, loading: false },
  insert: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

describe("WaitlistWelcomeDialog", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.auth = { user: null, loading: false };
    mocks.insert.mockReset();
    mocks.insert.mockResolvedValue({ error: null });
    mocks.from.mockReset();
    mocks.from.mockReturnValue({ insert: mocks.insert });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens for a first-time guest and explains the app's three main actions", async () => {
    render(<WaitlistWelcomeDialog />);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByText(/SmartBoards/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Good ideas grow with people behind them." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pitch your idea" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Back work you believe in" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Stay close to the process" })).toBeInTheDocument();
  });

  it("stays closed on a scan-to-back visit so the pledge sheet stays reachable", async () => {
    window.history.replaceState({}, "", "/pitch/cozal-live-run?back=1");
    render(<WaitlistWelcomeDialog />);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    window.history.replaceState({}, "", "/");
  });

  it("stays closed after a visitor has already dismissed it", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    render(<WaitlistWelcomeDialog />);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("opens for first-time signed-in members, including onboarding", async () => {
    mocks.auth.user = { id: "member-id" };
    render(<WaitlistWelcomeDialog />);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("lets a returning signed-in member reopen the welcome", async () => {
    mocks.auth.user = { id: "member-id" };
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    window.localStorage.setItem(WAITLIST_REMINDER_KEY, "seen");
    render(<WaitlistWelcomeDialog />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join the list" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("reminds signed-in members after 15 seconds of browsing", async () => {
    mocks.auth.user = { id: "member-id" };
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => { vi.advanceTimersByTime(15_000); });
    vi.useRealTimers();
    expect(await screen.findByRole("heading", { name: "Still looking around?" })).toBeInTheDocument();
  });

  it("waits until the initial sign-in check finishes", async () => {
    mocks.auth.loading = true;
    const { rerender } = render(<WaitlistWelcomeDialog />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    mocks.auth.loading = false;
    rerender(<WaitlistWelcomeDialog />);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("does not automatically prompt someone who already joined", () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "joined");
    render(<WaitlistWelcomeDialog />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("remembers when a guest chooses to explore first", async () => {
    render(<WaitlistWelcomeDialog />);
    fireEvent.click(await screen.findByRole("button", { name: "Explore first" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(window.localStorage.getItem(WAITLIST_WELCOME_KEY)).toBe("dismissed");
  });

  it("stores a normalized email and shows the success state", async () => {
    render(<WaitlistWelcomeDialog />);
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: " Person@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));

    expect(await screen.findByRole("heading", { name: "You’re on the list." })).toBeInTheDocument();
    expect(mocks.insert).toHaveBeenCalledWith({ email: "person@example.com" });
    expect(window.localStorage.getItem(WAITLIST_WELCOME_KEY)).toBe("joined");
    expect(screen.getByText(/person@example.com/)).toBeInTheDocument();
  });

  it("keeps the dialog open with an inline error when signup fails", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "42501", message: "Not allowed" } });
    render(<WaitlistWelcomeDialog />);
    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "person@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't add that email. Try again.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(window.localStorage.getItem(WAITLIST_WELCOME_KEY)).toBeNull();
  });

  it("reminds a browsing guest after 15 seconds", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    vi.useRealTimers();

    expect(await screen.findByRole("heading", { name: "Still looking around?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Maybe later" })).toBeInTheDocument();
  });

  it("does not remind before 15 seconds have passed", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(14_000);
    });
    vi.useRealTimers();

    expect(screen.queryByRole("heading", { name: "Still looking around?" })).not.toBeInTheDocument();
  });

  it("holds the reminder while the welcome dialog is still open", async () => {
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    vi.useRealTimers();

    expect(screen.getByRole("heading", { name: "Good ideas grow with people behind them." })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Still looking around?" })).not.toBeInTheDocument();
  });

  it("never reminds someone who already joined the waitlist", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "joined");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    vi.useRealTimers();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("reminds only once per browser", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    vi.useRealTimers();

    fireEvent.click(await screen.findByRole("button", { name: "Maybe later" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(window.localStorage.getItem(WAITLIST_REMINDER_KEY)).toBe("seen");

    vi.useFakeTimers();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    vi.useRealTimers();

    expect(screen.queryByRole("heading", { name: "Still looking around?" })).not.toBeInTheDocument();
  });

  it("lets a guest join from the reminder popup", async () => {
    window.localStorage.setItem(WAITLIST_WELCOME_KEY, "dismissed");
    vi.useFakeTimers();
    render(<WaitlistWelcomeDialog />);
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    vi.useRealTimers();

    fireEvent.change(await screen.findByLabelText("Email address"), { target: { value: "person@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));

    expect(await screen.findByRole("heading", { name: "You’re on the list." })).toBeInTheDocument();
    expect(mocks.insert).toHaveBeenCalledWith({ email: "person@example.com" });
    expect(window.localStorage.getItem(WAITLIST_WELCOME_KEY)).toBe("joined");
  });
});
