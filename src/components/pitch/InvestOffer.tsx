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

const TESTS: { id: AccreditedTest; label: string }[] = [
  { id: "income", label: "Income over $200,000" },
  { id: "spouse", label: "Income over $300,000 with a spouse" },
  { id: "financial", label: "Net financial assets over $1 million" },
  { id: "net", label: "Net assets over $5 million" },
];

export function InvestOffer({ pitch, track, terms }: { pitch: PitchRow; track: TrackWork[]; terms: RaiseConfig }) {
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
  const priced = terms.capCad != null || terms.discountPercent != null;

  const submit = async () => {
    setError("");
    if (!user) { setError("Sign in to continue."); return; }
    if (!name.trim() || !email.includes("@")) { setError("Add your name and email."); return; }
    if (path === "ffba" && !relationship.trim()) { setError("Name how you know Michael Lé."); return; }
    if (signed.trim().toLowerCase() !== name.trim().toLowerCase()) { setError("Type your name to sign."); return; }
    setBusy(true);
    try {
      if (path === "interest") {
        await saveInvestorInterest({
          pitchId: pitch.id,
          userId: user.id,
          name: name.trim(),
          email: email.trim(),
          amountRange: amount.trim() || "Not stated",
          accredited: "no",
          note: "Interest list. Not an offer of securities.",
        });
        setDone("You are on the interest list. No money was taken.");
        return;
      }
      const row = {
        pitch_id: pitch.id,
        user_id: user.id,
        signer_name: name.trim(),
        signer_email: email.trim().toLowerCase(),
        path,
        eligibility: path === "accredited" ? test : relationship.trim(),
        instrument: kind,
        amount_cad: Number(amount) > 0 ? Number(amount) : null,
        cap_cad: terms.capCad,
        discount_percent: terms.discountPercent,
        acknowledgement_version: terms.agreementVersion || INVEST_ACK_VERSION,
        signature_name: signed.trim(),
        status: "commitment",
      };
      const table = supabase as unknown as { from: (name: string) => { insert: (value: typeof row) => Promise<{ error: { message: string } | null }> } };
      const { error: saveError } = await table.from("pitch_investments").insert(row);
      if (saveError) throw new Error(saveError.message);
      setDone(priced
        ? "Commitment signed. No money is taken until Michael Lé countersigns and Square sends an invoice."
        : "Commitment signed. Price terms are not set, so this is a commitment only. No money was taken.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That could not be saved. The investments table may still need to be applied.");
    } finally {
      setBusy(false);
    }
  };

  if (done) return <p className="mt-6 text-sm font-light leading-relaxed" role="status">{done}</p>;

  return (
    <form className="mt-8 space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      {track.length > 0 && (
        <ul className="space-y-2 text-sm">
          {track.map((work) => (
            <li key={work.title} className="flex justify-between gap-4">
              <span>{work.title}</span>
              <span className="tabular-nums">{(work.views ?? work.impressions)?.toLocaleString("en-CA")}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm font-light leading-relaxed">{instrumentLabel(kind)}</p>
      {priced ? (
        <p className="text-sm font-light">
          {terms.capCad != null ? `Cap ${terms.capCad.toLocaleString("en-CA")} CAD. ` : ""}
          {terms.discountPercent != null ? `Discount ${terms.discountPercent}%.` : ""}
        </p>
      ) : (
        <p className="text-sm font-light">Cap and discount are not set. A signature here is a commitment only.</p>
      )}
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
