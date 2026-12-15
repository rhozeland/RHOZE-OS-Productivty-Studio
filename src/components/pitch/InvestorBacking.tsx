/**
 * Investor path. A register-interest form, not a pledge and not a payment.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { investorInterestOpen, saveInvestorInterest } from "@/lib/pitch-db";
import { AMOUNT_RANGES, INVESTOR_INTEREST_COPY } from "@/lib/pitch-status";

const ACCREDITED = [
  ["yes", "Yes"],
  ["no", "No"],
  ["not_sure", "Not sure"],
] as const;

function inputError(userId: string | null, name: string, email: string): string {
  if (!userId) return "Sign in to register interest.";
  if (!name.trim() || !email.includes("@")) return "Add your name and email.";
  return "";
}

async function registerInterest(input: {
  pitchId: string;
  userId: string;
  name: string;
  email: string;
  range: string;
  accredited: string;
  note: string;
}): Promise<void> {
  await saveInvestorInterest({
    pitchId: input.pitchId,
    userId: input.userId,
    name: input.name,
    email: input.email,
    amountRange: input.range,
    accredited: input.accredited,
    note: input.note,
  });
}

function AccreditedChoice({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div role="group" aria-label="Accredited" className="flex flex-wrap gap-2">
      {ACCREDITED.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`h-9 rounded-full px-3 text-sm ${value === key ? "bg-[#231F20] text-white" : "bg-muted"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function InvestorBacking({ pitchId, userId }: { pitchId: string; userId: string | null }) {
  const open = useQuery({ queryKey: ["investor-open", pitchId], queryFn: () => investorInterestOpen(pitchId), retry: false });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [range, setRange] = useState<string>(AMOUNT_RANGES[0]);
  const [accredited, setAccredited] = useState("not_sure");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const problem = inputError(userId, name, email);
    setError(problem);
    if (problem || !userId) return;
    setBusy(true);
    try {
      await registerInterest({ pitchId, userId, name, email, range, accredited, note });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That interest did not save.");
    } finally {
      setBusy(false);
    }
  };

  if (open.data === false) return <p className="mt-6 text-sm font-light">This pitch is not taking investor interest.</p>;
  if (done) return <p className="mt-6 text-sm" role="status">Interest registered. No money was taken.</p>;

  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <p className="text-sm font-light leading-relaxed">{INVESTOR_INTEREST_COPY}</p>
      <Field label="Name" value={name} onChange={setName} />
      <Field label="Email" value={email} onChange={setEmail} type="email" />
      <label className="block space-y-2">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Amount range</span>
        <select value={range} onChange={(event) => setRange(event.target.value)} className="h-12 w-full rounded-2xl border bg-background px-3 text-sm">
          {AMOUNT_RANGES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <AccreditedChoice value={accredited} onChange={setAccredited} />
      <label className="block space-y-2">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Note</span>
        <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="rounded-2xl" />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full rounded-full" disabled={busy}>{busy ? "Saving..." : "Register interest"}</Button>
    </form>
  );
}

function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <label className="block space-y-2">
      <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">{label}</span>
      <Input type={type} value={value} onChange={(event) => onChange(event.target.value)} className="h-12 rounded-2xl" />
    </label>
  );
}
