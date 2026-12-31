/**
 * Prototype waitlist row. Success replaces the form in place.
 * Nothing opens on a timer.
 */
import { useState, type FormEvent } from "react";
import { saveWaitlist } from "@/lib/waitlist";

export function RzWaitlist({ id, note = true }: { id: string; note?: boolean }) {
  const [email, setEmail] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await saveWaitlist(email);
    setBusy(false);
    if (result.status === "error") {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDone(true);
  };

  return (
    <form className={`wl${invalid ? " invalid" : ""}${done ? " done" : ""}`} noValidate onSubmit={submit}>
      <div className="wl-row">
        <label className="sr" htmlFor={id}>Email address</label>
        <input id={id} type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(e) => { setEmail(e.target.value); setInvalid(false); }} />
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Joining" : "Join the waitlist"}</button>
      </div>
      <span className="wl-err" role="alert">Enter a valid email address.</span>
      {note && <span className="wl-note wl-note-strong">Q1 2027 Rhozeland event waitlist</span>}
      <div className="wl-done" role="status">
        <span className="wl-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
        <span><b>You’re on the waitlist.</b><br /><span className="small muted">We’ll email you about the Q1 2027 Rhozeland event.</span></span>
      </div>
    </form>
  );
}
