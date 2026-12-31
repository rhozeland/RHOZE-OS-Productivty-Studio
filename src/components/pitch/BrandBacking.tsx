/**
 * Brand path. A request only. The invoice is sent when the creator accepts.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCad } from "@/lib/backer-format";
import { listPackages, loadAgreementVersion, saveSponsorshipRequest, type SponsorPackage } from "@/lib/pitch-db";
import { SPONSORSHIP_AGREEMENT } from "@/lib/pitch-status";

type BrandFields = {
  userId: string | null;
  company: string;
  email: string;
  agreed: boolean;
  ready: boolean;
};

function brandProblem(fields: BrandFields): string {
  if (!fields.userId) return "Sign in to send a sponsorship request.";
  if (!fields.company.trim()) return "Add the company name and a contact email.";
  if (!fields.email.includes("@")) return "Add the company name and a contact email.";
  if (!fields.agreed) return "Check I agree to send the request.";
  if (!fields.ready) return "Check I agree to send the request.";
  return "";
}

function canSend(problem: string, userId: string | null, chosen: SponsorPackage | undefined, ready: boolean): boolean {
  if (problem) return false;
  if (!userId) return false;
  if (!chosen) return false;
  return ready;
}

function catalogueEmpty(loaded: boolean, count: number): boolean {
  if (!loaded) return false;
  return count === 0;
}

function sendLocked(busy: boolean, hasPackage: boolean, ready: boolean): boolean {
  if (busy) return true;
  if (!hasPackage) return true;
  return !ready;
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
    const problem = brandProblem({ userId, company, email, agreed, ready: !!agreement.data });
    setError(problem);
    if (!canSend(problem, userId, chosen, !!agreement.data)) return;
    setBusy(true);
    try {
      await saveSponsorshipRequest({
        pitchId,
        userId: userId as string,
        packageId: chosen!.id,
        company,
        email,
        note,
        agreementVersion: agreement.data!.version,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request did not send.");
    } finally {
      setBusy(false);
    }
  };

  if (packages.isError) return <p className="mt-6 text-sm font-light">Packages coming soon.</p>;
  if (catalogueEmpty(packages.isSuccess, rows.length)) return <p className="mt-6 text-sm font-light">Packages coming soon.</p>;
  if (done) return <p className="mt-6 text-sm" role="status">Request sent. If the creator accepts, Square emails an invoice for the full package.</p>;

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
      <Button type="submit" className="w-full rounded-full" disabled={sendLocked(busy, !!chosen, !!agreement.data)}>
        {busy ? "Sending..." : "Send request"}
      </Button>
    </form>
  );
}

function PackageChoice({ item, on, onPick }: { item: SponsorPackage; on: boolean; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={`w-full rounded-2xl border px-4 py-3 text-left ${on ? "border-[#231F20] bg-white" : "border-transparent bg-muted"}`}>
      <p className="text-sm font-medium">{item.name}</p>
      {/* A zero amount is a custom quote, not a free package. */}
      <p className="text-sm tabular-nums">{item.amount_cad > 0 ? formatCad(item.amount_cad) : "Custom quote"}</p>
      {item.deliverables.length > 0 && (
        <ul className="mt-2 list-disc pl-4 text-sm font-light text-[#231F20]/75">
          {item.deliverables.map((line) => <li key={line}>{line}</li>)}
        </ul>
      )}
    </button>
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
