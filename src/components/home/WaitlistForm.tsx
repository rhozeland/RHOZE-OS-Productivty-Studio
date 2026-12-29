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

type Tone = "light" | "dark";

export function WaitlistForm({ id, labelled = true, tone = "light" }: { id: string; compact?: boolean; labelled?: boolean; tone?: Tone }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<WaitStatus>("idle");
  const [note, setNote] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("busy");
    const result = await saveWaitlist(email);
    setEmail(emailAfterSave(result.status, email));
    setStatus(result.status);
    setNote(result.note);
  };

  if (status === "done") return <WaitlistDone note={note} tone={tone} />;
  return (
    <WaitlistFields
      id={id}
      email={email}
      status={status}
      note={note}
      labelled={labelled}
      tone={tone}
      onEmail={setEmail}
      onSubmit={submit}
    />
  );
}

/** Dark bands need white type. Light bands keep ink. */
function toneClass(tone: Tone) {
  if (tone === "dark") return "text-white";
  return "text-[#231F20]";
}

function emailAfterSave(status: WaitStatus, email: string) {
  if (status === "done") return "";
  return email;
}

function WaitlistDone({ note, tone }: { note: string; tone: Tone }) {
  return <p role="status" className={`text-sm font-medium ${toneClass(tone)}`}>{note}</p>;
}

function WaitlistFields({
  id, email, status, note, labelled, tone, onEmail, onSubmit,
}: {
  id: string;
  email: string;
  status: WaitStatus;
  note: string;
  labelled: boolean;
  tone: Tone;
  onEmail: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const locked = status === "busy";
  return (
    <form onSubmit={onSubmit} className="w-full">
      <WaitlistLabel show={labelled} tone={tone} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor={id}>Email address</label>
        {/* shrink-0 keeps the 48px field from collapsing when the form stacks on a phone. */}
        <input
          id={id}
          type="email"
          autoComplete="email"
          value={email}
          disabled={locked}
          onChange={(event) => onEmail(event.target.value)}
          placeholder="Email address"
          className="h-12 min-h-[48px] w-full shrink-0 rounded-full border border-[#231F20]/15 bg-white px-4 text-base text-[#231F20] outline-none placeholder:text-[#231F20]/70 focus-visible:ring-2 focus-visible:ring-[#231F20] sm:w-auto sm:flex-1"
        />
        {/* Yellow is the one accent, and only on this main action. */}
        <button type="submit" disabled={locked} data-liquid-glass="off" className="inline-flex h-12 min-h-[48px] w-full shrink-0 items-center justify-center rounded-full bg-[#FAE704] px-5 text-sm font-medium text-[#231F20] disabled:opacity-60 sm:w-auto">
          {WAIT_LABEL[status]}
        </button>
      </div>
      <WaitlistError note={note} status={status} tone={tone} />
    </form>
  );
}

function WaitlistLabel({ show, tone }: { show: boolean; tone: Tone }) {
  if (!show) return null;
  // The event name sits above the field so the yellow button is not read as an app signup.
  return <p className={`mb-2 text-sm font-medium ${toneClass(tone)}`}>{WAITLIST_EVENT_LINE}</p>;
}

function WaitlistError({ note, status, tone }: { note: string; status: WaitStatus; tone: Tone }) {
  if (!note || status !== "error") return null;
  return <p role="status" className={`mt-2 text-sm ${toneClass(tone)}`}>{note}</p>;
}
