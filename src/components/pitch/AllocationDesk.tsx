/**
 * The creator's use of funds. Percents must add to 100 before they save.
 * Everyone else sees the saved split, or the preset.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Row = { label: string; percent: number };

const PLANS: Record<string, { label: string; parts: [string, number][] }> = {
  "cozal-live-run": { label: "Music and live", parts: [["Events and venue", 35], ["Marketing and promotion", 30], ["Production", 25], ["Contingency", 10]] },
  "solstalgia-mall": { label: "Game", parts: [["Equipment and tech", 45], ["Marketing and promotion", 25], ["Events and venue", 15], ["Production", 10], ["Contingency", 5]] },
  "server-incognito": { label: "Art and installation", parts: [["Production", 40], ["Equipment and tech", 30], ["Marketing and promotion", 20], ["Contingency", 10]] },
  "fus-freestyles-season-2": { label: "Series", parts: [["Production", 45], ["Talent and team", 25], ["Marketing and promotion", 20], ["Contingency", 10]] },
  "rhozeland-house": { label: "Company", parts: [["Production", 40], ["Marketing and promotion", 30], ["Talent and team", 20], ["Contingency", 10]] },
};

function presetRows(slug: string): Row[] {
  const plan = PLANS[slug];
  if (!plan) return [];
  return plan.parts.map(([label, percent]) => ({ label, percent }));
}

// Visitors see the split. Only the owner is told whether it can be saved.
function allocationTotal(total: number, owner: boolean): string {
  if (!owner) return `Total ${total}%.`;
  if (total === 100) return `Total ${total}%. Ready to save.`;
  return `Total ${total}%. The total must equal 100.`;
}

function cad(goal: number, percent: number): string {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(goal * percent / 100);
}

function savedRows(value: unknown): Row[] | null {
  if (!value || typeof value !== "object") return null;
  const allocation = (value as { allocation?: unknown }).allocation;
  if (!Array.isArray(allocation)) return null;
  const rows = allocation.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const label = (item as { label?: unknown }).label;
    const percent = Number((item as { percent?: unknown }).percent);
    if (typeof label !== "string" || !Number.isFinite(percent)) return [];
    return [{ label, percent }];
  });
  if (rows.length === 0) return null;
  return rows;
}

export function AllocationDesk({ slug, goal, pitchId, owner }: { slug: string; goal: number; pitchId: string; owner: boolean }) {
  const plan = PLANS[slug];
  const [rows, setRows] = useState<Row[]>(() => presetRows(slug));
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle().then(({ data }) => {
      if (!live) return;
      const saved = savedRows(data?.raise_config);
      if (saved) setRows(saved);
    });
    return () => { live = false; };
  }, [pitchId]);
  if (!plan) return null;
  const total = rows.reduce((sum, row) => sum + (Number(row.percent) || 0), 0);
  const save = async () => {
    if (total !== 100) return;
    const { data } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
    const current = data?.raise_config && typeof data.raise_config === "object" ? data.raise_config : {};
    const { error } = await supabase.from("pitches").update({ raise_config: { ...(current as Record<string, unknown>), allocation: rows } as never }).eq("id", pitchId);
    setNote(error ? error.message : "Saved.");
  };
  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Planned allocation, set by the creator</p>
      <h2 className="mt-2 font-display text-2xl">{plan.label}</h2>
      <ul className="mt-4 space-y-3">
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`} className="grid grid-cols-[1fr_5rem_auto] items-center gap-3 text-sm">
            {owner ? <Input value={row.label} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} className="rounded-2xl" /> : <span>{row.label}</span>}
            {owner ? <Input inputMode="numeric" value={String(row.percent)} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, percent: Number(event.target.value) || 0 } : item))} className="rounded-2xl tabular-nums" /> : <span className="tabular-nums text-right">{row.percent}%</span>}
            <span className="tabular-nums text-[#231F20]/60">{cad(goal, row.percent)}{owner && <button type="button" className="ml-3 text-xs underline" onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button>}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm tabular-nums">{allocationTotal(total, owner)}</p>
      {owner && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows([...rows, { label: "New line", percent: 0 }])}>Add a line</Button>
          <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows(presetRows(slug))}>Reset to preset</Button>
          <Button type="button" className="rounded-full" disabled={total !== 100} onClick={() => { void save(); }}>Save allocation</Button>
        </div>
      )}
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}
