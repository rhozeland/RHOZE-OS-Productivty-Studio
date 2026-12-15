/**
 * Three ways to back one pitch. Fan pledges. Brand asks for a package.
 * Investor only registers interest. No payment is taken here.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCad } from "@/lib/backer-format";
import {
  investorInterestOpen,
  listPackages,
  loadAgreementVersion,
  saveInvestorInterest,
  saveSponsorshipRequest,
  type SponsorPackage,
} from "@/lib/pitch-db";
import { AMOUNT_RANGES, INVESTOR_INTEREST_COPY, SPONSORSHIP_AGREEMENT } from "@/lib/pitch-status";

export type BackingMode = "fan" | "brand" | "investor";

export function BackingSwitch({ mode, onChange }: { mode: BackingMode; onChange: (mode: BackingMode) => void }) {
  const options: { id: BackingMode; label: string }[] = [
    { id: "fan", label: "Fan" },
    { id: "brand", label: "Brand" },
    { id: "investor", label: "Investor" },
  ];
  return (
    <div role="tablist" aria-label="Ways to back" className="mt-4 grid grid-cols-3 rounded-full bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={mode === option.id}
          onClick={() => onChange(option.id)}
          className={`h-9 rounded-full text-sm font-medium ${mode === option.id ? "bg-[#231F20] text-white" : "text-[#231F20]/70"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function BrandBacking({ pitchId, userId }: { pitchId: string; userId: string | null }) {
  const packages = useQuery({ queryKey: ["sponsor-packages", pitchId], queryFn: () => listPackages(pitchId), retry: false });
  const agreement = useQuery({
    queryKey: ["sponsorship-agreement"],
    queryFn: () => loadAgreementVersion(SPONSORSHIP_AGREEMENT),
    retry: false,
  });
  const [packageId, setPackageId] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const rows = packages.data ?? [];
  const chosen = rows.find((item) => item.id === packageId) ?? rows[0];

  const submit = async () => {
    setError("");
    if (!userId) {
      setError("Sign in to send a sponsorship request.");
      return;
    }
    if (!chosen) return;
    if (!company.trim() || !email.includes("@")) {
      setError("Add the company name and a contact email.");
      return;
    }
    if (!agreed || !agreement.data) {
      setError("Check I agree to send the request.");
      return;
    }
    setBusy(true);
    try {
      await saveSponsorshipRequest({
        pitchId,
        userId,
        packageId: chosen.id,
        company,
        email,
        note,
        agreementVersion: agreement.data.version,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request did not send.");
    } finally {
      setBusy(false);
    }
  };

  if (packages.isError || (packages.isSuccess && rows.length === 0)) {
    return <p className="mt-6 text-sm font-light">Packages coming soon.</p>;
  }
  if (done) return <p className="mt-6 text-sm" role="status">Request sent. The creator will accept or decline it. No payment was taken.</p>;

  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className="space-y-2">
        {rows.map((item) => (
          <PackageChoice key={item.id} item={item} on={chosen?.id === item.id} onPick={() => setPackageId(item.id)} />
        ))}
      </div>
      <Field label="Company name" value={company} onChange={setCompany} />
      <Field label="Contact email" value={email} onChange={setEmail} type="email" />
      <label className="block space-y-2">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Note</span>
        <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="rounded-2xl" />
      </label>
      <div className="rounded-2xl bg-muted px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Agreement {agreement.data?.version}</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{agreement.data?.body || "Loading the agreement."}</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={agreed} onCheckedChange={(value) => setAgreed(value === true)} className="mt-0.5" />
        <span>I agree</span>
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full rounded-full" disabled={busy || !chosen || !agreement.data}>
        {busy ? "Sending..." : "Send request"}
      </Button>
    </form>
  );
}

function PackageChoice({ item, on, onPick }: { item: SponsorPackage; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={`w-full rounded-2xl border px-4 py-3 text-left ${on ? "border-[#231F20] bg-white" : "border-transparent bg-muted"}`}>
      <p className="text-sm font-medium">{item.name}</p>
      <p className="text-sm tabular-nums">{formatCad(item.amount_cad)}</p>
      {item.deliverables.length > 0 && (
        <ul className="mt-2 list-disc pl-4 text-sm font-light text-[#231F20]/75">
          {item.deliverables.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
    </button>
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
  const closed = open.data === false;

  const submit = async () => {
    setError("");
    if (!userId) {
      setError("Sign in to register interest.");
      return;
    }
    if (!name.trim() || !email.includes("@")) {
      setError("Add your name and email.");
      return;
    }
    setBusy(true);
    try {
      await saveInvestorInterest({ pitchId, userId, name, email, amountRange: range, accredited, note });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That interest did not save.");
    } finally {
      setBusy(false);
    }
  };

  if (closed) return <p className="mt-6 text-sm font-light">This pitch is not taking investor interest.</p>;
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
      <div role="group" aria-label="Accredited" className="flex flex-wrap gap-2">
        {[
          ["yes", "Yes"],
          ["no", "No"],
          ["not_sure", "Not sure"],
        ].map(([value, label]) => (
          <button key={value} type="button" aria-pressed={accredited === value} onClick={() => setAccredited(value)} className={`h-9 rounded-full px-3 text-sm ${accredited === value ? "bg-[#231F20] text-white" : "bg-muted"}`}>
            {label}
          </button>
        ))}
      </div>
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
