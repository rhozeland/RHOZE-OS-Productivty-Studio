/**
 * The top of the private project page: money in, updates out, and the words a lawyer can change.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatCad } from "@/lib/backer-format";
import { listPitchPledges, postUpdate } from "@/lib/pitch-db";
import { DEFAULT_RAISE, parseRaiseConfig, type RaiseConfig } from "@/lib/raise-config";

export function RaiseDesk({ pitchId, canEdit }: { pitchId: string; canEdit: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const pledges = useQuery({ queryKey: ["studio-pledges", pitchId], queryFn: () => listPitchPledges(pitchId) });
  const config = useQuery({ queryKey: ["raise-config", pitchId], queryFn: () => loadRaise(pitchId) });
  const [draft, setDraft] = useState<RaiseConfig>(DEFAULT_RAISE);
  const [update, setUpdate] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { if (config.data) setDraft(config.data); }, [config.data]);

  const paid = (pledges.data ?? []).filter((row) => row.status === "paid");
  const total = paid.reduce((sum, row) => sum + row.amount_cad, 0);

  const save = async () => {
    const message = await saveRaise(pitchId, draft);
    setNote(message);
    await queryClient.invalidateQueries({ queryKey: ["raise-config", pitchId] });
  };

  const publish = async () => {
    const message = await publishUpdate({ pitchId, userId: user?.id, update });
    if (!message) return;
    if (message === "Update posted.") setUpdate("");
    setNote(message);
  };

  return (
    <section className="rounded-[28px] bg-white/80 p-6 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl">
      <PledgeList paid={paid} total={total} />
      {canEdit && <UpdateBox update={update} setUpdate={setUpdate} onPost={() => { void publish(); }} />}
      {canEdit && <TermsEditor draft={draft} setDraft={setDraft} onSave={() => { void save(); }} />}
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}

async function loadRaise(pitchId: string): Promise<RaiseConfig> {
  const { data, error } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
  if (error) return DEFAULT_RAISE;
  return parseRaiseConfig(data?.raise_config);
}

async function saveRaise(pitchId: string, draft: RaiseConfig): Promise<string> {
  const { error } = await supabase.from("pitches").update({ raise_config: draft as unknown as Record<string, never> }).eq("id", pitchId);
  if (error) return error.message;
  return "Terms saved. The public page uses these words.";
}

async function publishUpdate(input: { pitchId: string; userId: string | undefined; update: string }): Promise<string> {
  if (!input.userId) return "";
  if (!input.update.trim()) return "";
  try {
    await postUpdate(input.pitchId, input.userId, input.update.trim());
    return "Update posted.";
  } catch (err) {
    if (err instanceof Error) return err.message;
    return "The update did not post.";
  }
}

function PledgeList({ paid, total }: { paid: { id: string; reward_tier: string | null; agreement_version: string; amount_cad: number }[]; total: number }) {
  const label = paid.length === 1 ? "backer" : "backers";
  return (
    <>
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Raising</p>
      <p className="mt-4 font-display text-4xl tabular-nums">{formatCad(total)}</p>
      <p className="mt-1 text-sm font-light text-[#231F20]/60">{paid.length} paid {label}</p>
      <ul className="mt-6 space-y-2 text-sm">
        {paid.slice(0, 8).map((row) => (
          <li key={row.id} className="flex justify-between gap-3 rounded-2xl bg-[#F4F6F7] px-3 py-2">
            <span>{row.reward_tier || "Pledge"} · {row.agreement_version}</span>
            <span className="tabular-nums">{formatCad(row.amount_cad)}</span>
          </li>
        ))}
        {paid.length === 0 && <li className="font-light text-[#231F20]/60">No paid pledges yet.</li>}
      </ul>
    </>
  );
}

function UpdateBox({ update, setUpdate, onPost }: { update: string; setUpdate: (value: string) => void; onPost: () => void }) {
  return (
    <>
      <label className="mt-6 block text-sm font-light">
        Post an update
        <Textarea value={update} onChange={(event) => setUpdate(event.target.value)} rows={3} className="mt-2 rounded-2xl" />
      </label>
      <Button type="button" className="mt-3 rounded-full" onClick={onPost}>Post update</Button>
    </>
  );
}

function TermsEditor({ draft, setDraft, onSave }: { draft: RaiseConfig; setDraft: (next: RaiseConfig) => void; onSave: () => void }) {
  return (
    <div className="mt-8 space-y-3 border-t border-[#231F20]/10 pt-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/40">Terms a lawyer can change</p>
      <Field label="Agreement version" value={draft.agreementVersion} onChange={(value) => setDraft({ ...draft, agreementVersion: value })} />
      <label className="block text-sm">Backer agreement
        <Textarea value={draft.agreementBody} onChange={(event) => setDraft({ ...draft, agreementBody: event.target.value })} rows={6} className="mt-2 rounded-2xl" />
      </label>
      <label className="block text-sm">Brand summary
        <Textarea value={draft.sponsorBody} onChange={(event) => setDraft({ ...draft, sponsorBody: event.target.value })} rows={3} className="mt-2 rounded-2xl" />
      </label>
      <label className="block text-sm">Eligibility note
        <Textarea value={draft.eligibilityNote} onChange={(event) => setDraft({ ...draft, eligibilityNote: event.target.value })} rows={4} className="mt-2 rounded-2xl" />
      </label>
      <MoneyFields draft={draft} setDraft={setDraft} />
      <Button type="button" variant="outline" className="rounded-full" onClick={onSave}>Save terms</Button>
      <p className="text-xs font-light text-[#231F20]/50">After a countersigned investment, file Form 45-106F1 within 10 days. The Square invoice is sent by hand until that step is turned on.</p>
    </div>
  );
}

function optionalNumber(value: string): number | null {
  if (!value.trim()) return null;
  return Number(value);
}

function MoneyFields({ draft, setDraft }: { draft: RaiseConfig; setDraft: (next: RaiseConfig) => void }) {
  const cap = draft.capCad == null ? "" : String(draft.capCad);
  const discount = draft.discountPercent == null ? "" : String(draft.discountPercent);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Cap, CAD" value={cap} onChange={(value) => setDraft({ ...draft, capCad: optionalNumber(value) })} />
      <Field label="Discount %" value={discount} onChange={(value) => setDraft({ ...draft, discountPercent: optionalNumber(value) })} />
      <Field label="Minimum pledge" value={String(draft.minPledgeCad)} onChange={(value) => setDraft({ ...draft, minPledgeCad: Number(value) || 1 })} />
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm">
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 h-10 w-full rounded-2xl border border-input bg-background px-3" />
    </label>
  );
}
