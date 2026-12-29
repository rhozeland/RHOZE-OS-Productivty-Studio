/**
 * Inline waitlist. Same saveWaitlist path as the rest of the app.
 * Success replaces the form in place. Nothing opens on a timer.
 */
import { useState, type FormEvent } from "react";
import { saveWaitlist, WAITLIST_EVENT_LINE, type WaitStatus } from "@/lib/waitlist";

const WAIT_LABEL: Record<WaitStatus, string> = {
  idle: "Join the waitlist",
  busy: "Joining",
  done: "You're in",
  error: "Join the waitlist",
};

export function WaitlistForm({ id, compact = false, labelled = true, tone = "light" }: { id: string; compact?: boolean; labelled?: boolean; tone?: "light" | "dark" }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<WaitStatus>("idle");
  const [note, setNote] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("busy");
    const result = await saveWaitlist(email);
    if (result.status === "done") setEmail("");
    setStatus(result.status);
    setNote(result.note);
  };

  if (status === "done") {
    return <p role="status" className={`text-sm font-medium ${tone === "dark" ? "text-white" : "text-[#231F20]"}`}>{note}</p>;
  }

  const locked = status === "busy";
  return (
    <form onSubmit={submit} className="w-full">
      {/* The event name sits above the field so the yellow button is not read as an app signup. */}
      {labelled && <p className={`mb-2 text-sm font-medium ${tone === "dark" ? "text-white" : "text-[#231F20]"}`}>{WAITLIST_EVENT_LINE}</p>}
      <div className={`flex gap-3 ${compact ? "flex-col sm:flex-row" : "flex-col sm:flex-row"}`}>
        <label className="sr-only" htmlFor={id}>Email address</label>
        {/* shrink-0 keeps the 48px field from collapsing when the form stacks on a phone. */}
        <input
          id={id}
          type="email"
          autoComplete="email"
          value={email}
          disabled={locked}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Email address"
          className="h-12 min-h-[48px] w-full shrink-0 rounded-full border border-[#231F20]/15 bg-white px-4 text-base text-[#231F20] outline-none placeholder:text-[#231F20]/70 focus-visible:ring-2 focus-visible:ring-[#231F20] sm:w-auto sm:flex-1"
        />
        {/* Yellow is the one accent, and only on this main action. */}
        <button type="submit" disabled={locked} data-liquid-glass="off" className="inline-flex h-12 min-h-[48px] w-full shrink-0 items-center justify-center rounded-full bg-[#FAE704] px-5 text-sm font-medium text-[#231F20] disabled:opacity-60 sm:w-auto">
          {WAIT_LABEL[status]}
        </button>
      </div>
      {note && status === "error" && <p role="status" className={`mt-2 text-sm ${tone === "dark" ? "text-white" : "text-[#231F20]"}`}>{note}</p>}
    </form>
  );
}
