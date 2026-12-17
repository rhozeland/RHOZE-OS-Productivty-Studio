/**
 * Eligibility, a commitment, and a typed signature.
 * No card is charged here. The words come from the pitch config when a lawyer changes them.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { saveInvestorInterest } from "@/lib/pitch-db";
import { investingBlock, loadAccountDetails } from "@/lib/account-onboarding";
import type { PitchRow } from "@/lib/pitch-db";
import type { TrackWork } from "@/lib/pitch-demos";
import {
  INVEST_ACK_VERSION,
  acknowledgement,
  instrumentForSlug,
  instrumentLabel,
  investPath,
  type AccreditedTest,
} from "@/lib/pitch-invest";
import type { RaiseConfig } from "@/lib/raise-config";

function offerProblem(input: { user: boolean; name: string; email: string; path: string; relationship: string; signed: string }): string {
  if (!input.user) return "Sign in to continue.";
  if (!input.name.trim()) return "Add your name and email.";
  if (!input.email.includes("@")) return "Add your name and email.";
  if (input.path === "ffba" && !input.relationship.trim()) return "Name how you know Michael Lé.";
  const same = input.signed.trim().toLowerCase() === input.name.trim().toLowerCase();
  if (!same) return "Type your name to sign.";
  return "";
}

function commitmentNote(priced: boolean): string {
  if (priced) return "Commitment signed. No money is taken until Michael Lé countersigns and Square sends an invoice.";
  return "Commitment signed. Price terms are not set, so this is a commitment only. No money was taken.";
}

async function storeOffer(input: {
  pitch: PitchRow;
  userId: string;
  path: string;
  name: string;
  email: string;
  amount: string;
  relationship: string;
  test: AccreditedTest;
  kind: ReturnType<typeof instrumentForSlug>;
  terms: RaiseConfig;
  signed: string;
}): Promise<string> {
  if (input.path === "interest") {
    await saveInvestorInterest({
      pitchId: input.pitch.id,
      userId: input.userId,
      name: input.name.trim(),
      email: input.email.trim(),
      amountRange: input.amount.trim() || "Not stated",
      accredited: "no",
      note: "Interest list. Not an offer of securities.",
    });
    return "You are on the interest list. No money was taken.";
  }
  const row = commitmentRow(input);
  const table = supabase as unknown as { from: (name: string) => { insert: (value: typeof row) => Promise<{ error: { message: string } | null }> } };
  const { error: saveError } = await table.from("pitch_investments").insert(row);
  if (saveError) throw new Error(saveError.message);
  return commitmentNote(input.terms.capCad != null || input.terms.discountPercent != null);
}

function commitmentRow(input: {
  pitch: PitchRow;
  userId: string;
  path: string;
  name: string;
  email: string;
  amount: string;
  relationship: string;
  test: AccreditedTest;
  kind: ReturnType<typeof instrumentForSlug>;
  terms: RaiseConfig;
  signed: string;
}) {
  const amount = Number(input.amount);
  return {
    pitch_id: input.pitch.id,
    user_id: input.userId,
    signer_name: input.name.trim(),
    signer_email: input.email.trim().toLowerCase(),
    path: input.path,
    eligibility: input.path === "accredited" ? input.test : input.relationship.trim(),
    instrument: input.kind,
    amount_cad: amount > 0 ? amount : null,
    cap_cad: input.terms.capCad,
    discount_percent: input.terms.discountPercent,
    acknowledgement_version: input.terms.agreementVersion || INVEST_ACK_VERSION,
    signature_name: input.signed.trim(),
    status: "commitment",
  };
}

function isPriced(terms: RaiseConfig): boolean {
  if (terms.capCad != null) return true;
  return terms.discountPercent != null;
}

const TESTS: { id: AccreditedTest; label: string }[] = [
  { id: "income", label: "Income over $200,000" },
  { id: "spouse", label: "Income over $300,000 with a spouse" },
  { id: "financial", label: "Net financial assets over $1 million" },
  { id: "net", label: "Net assets over $5 million" },
];

export function InvestOffer({ pitch, track, terms, onPassed }: { pitch: PitchRow; track: TrackWork[]; terms: RaiseConfig; onPassed?: (path: string) => void }) {
  const { user } = useAuth();
  const [choice, setChoice] = useState<"accredited" | "ffba" | "other">("other");
  const [test, setTest] = useState<AccreditedTest>("income");
  const [relationship, setRelationship] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [signed, setSigned] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const kind = instrumentForSlug(pitch.slug);
  const path = investPath({ accredited: choice === "accredited", ffba: choice === "ffba" });
  const words = path === "interest" ? terms.eligibilityNote : acknowledgement(path, instrumentLabel(kind));
  const priced = isPriced(terms);

  const submit = async () => {
    setError("");
    const problem = offerProblem({ user: !!user, name, email, path, relationship, signed });
    if (problem) { setError(problem); return; }
    if (!user) return;
    setBusy(true);
    try {
      if (path !== "interest") {
        const blocked = investingBlock(await loadAccountDetails(user.id));
        if (blocked) { setError(blocked); return; }
      }
      const message = await storeOffer({ pitch, userId: user.id, path, name, email, amount, relationship, test, kind, terms, signed });
      setDone(message);
      if (path !== "interest") onPassed?.(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That could not be saved. The investments table may still need to be applied.");
    } finally {
      setBusy(false);
    }
  };

  if (done) return <p className="mt-6 text-sm font-light leading-relaxed" role="status">{done}</p>;

  return (
    <CommitmentForm
      track={track}
      kind={kind}
      priced={priced}
      terms={terms}
      words={words}
      path={path}
      choice={choice}
      setChoice={setChoice}
      test={test}
      setTest={setTest}
      relationship={relationship}
      setRelationship={setRelationship}
      name={name}
      setName={setName}
      email={email}
      setEmail={setEmail}
      amount={amount}
      setAmount={setAmount}
      signed={signed}
      setSigned={setSigned}
      error={error}
      busy={busy}
      onSubmit={() => { void submit(); }}
    />
  );
}

function TrackLines({ track }: { track: TrackWork[] }) {
  if (track.length === 0) return null;
  return (
    <ul className="space-y-2 text-sm">
      {track.map((work) => (
        <li key={work.title} className="flex justify-between gap-4">
          <span>{work.title}</span>
          <span className="tabular-nums">{(work.views ?? work.impressions)?.toLocaleString("en-CA")}</span>
        </li>
      ))}
    </ul>
  );
}

function PriceNote({ priced, terms }: { priced: boolean; terms: RaiseConfig }) {
  if (!priced) return <p className="text-sm font-light">Cap and discount are not set. A signature here is a commitment only.</p>;
  const cap = terms.capCad == null ? "" : `Cap ${terms.capCad.toLocaleString("en-CA")} CAD. `;
  const discount = terms.discountPercent == null ? "" : `Discount ${terms.discountPercent}%.`;
  return <p className="text-sm font-light">{cap}{discount}</p>;
}

function CommitmentForm(props: {
  track: TrackWork[];
  kind: ReturnType<typeof instrumentForSlug>;
  priced: boolean;
  terms: RaiseConfig;
  words: string;
  path: string;
  choice: "accredited" | "ffba" | "other";
  setChoice: (value: "accredited" | "ffba" | "other") => void;
  test: AccreditedTest;
  setTest: (value: AccreditedTest) => void;
  relationship: string;
  setRelationship: (value: string) => void;
  name: string;
  setName: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
  amount: string;
  setAmount: (value: string) => void;
  signed: string;
  setSigned: (value: string) => void;
  error: string;
  busy: boolean;
  onSubmit: () => void;
}) {
  const { track, kind, priced, terms, words, path, choice, setChoice, test, setTest, relationship, setRelationship, name, setName, email, setEmail, amount, setAmount, signed, setSigned, error, busy } = props;
  return (
    <form className="mt-8 space-y-5" onSubmit={(event) => { event.preventDefault(); props.onSubmit(); }}>
      <TrackLines track={track} />
      <p className="text-sm font-light leading-relaxed">{instrumentLabel(kind)}</p>
      <PriceNote priced={priced} terms={terms} />
      <div className="flex flex-wrap gap-2">
        {([
          ["accredited", "Accredited"],
          ["ffba", "Friend or family"],
          ["other", "Interest list"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setChoice(id)} className={`h-9 rounded-full px-3 text-sm ${choice === id ? "bg-[#231F20] text-white" : "bg-[#F4F6F7]"}`}>{label}</button>
        ))}
      </div>
      {choice === "accredited" && (
        <div className="flex flex-wrap gap-2">
          {TESTS.map((item) => (
            <button key={item.id} type="button" onClick={() => setTest(item.id)} className={`h-9 rounded-full px-3 text-xs ${test === item.id ? "bg-[#231F20] text-white" : "bg-[#F4F6F7]"}`}>{item.label}</button>
          ))}
        </div>
      )}
      {choice === "ffba" && (
        <Input value={relationship} onChange={(event) => setRelationship(event.target.value)} placeholder="How you know Michael Lé" className="rounded-2xl" />
      )}
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Legal name" className="rounded-2xl" />
      <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" type="email" className="rounded-2xl" />
      <Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Amount you may commit, CAD" inputMode="decimal" className="rounded-2xl" />
      <p className="whitespace-pre-wrap text-sm font-light leading-relaxed">{words}</p>
      <Input value={signed} onChange={(event) => setSigned(event.target.value)} placeholder="Type your name to sign" className="rounded-2xl" />
      <p className="text-xs font-light text-[#231F20]/45">Templates should get a lawyer's look. You can still read and sign this version.</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="rounded-full" disabled={busy}>{busy ? "Saving..." : path === "interest" ? "Join the list" : "Sign the commitment"}</Button>
    </form>
  );
}
