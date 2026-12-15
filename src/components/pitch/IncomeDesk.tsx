/**
 * The owner edits how the project makes money. Rows move up, down, or off the list.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { INCOME_STATUSES, readIncome, seedIncome, type IncomeStatus, type IncomeStream } from "@/lib/income";

export function IncomeDesk({ slug, pitchId }: { slug: string; pitchId: string }) {
  const [rows, setRows] = useState<IncomeStream[]>(() => seedIncome(slug));
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle().then(({ data }) => {
      if (!live) return;
      setRows(readIncome(data?.raise_config, slug));
    });
    return () => { live = false; };
  }, [pitchId, slug]);

  const save = async () => {
    const { data } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
    const current = data?.raise_config && typeof data.raise_config === "object" ? data.raise_config : {};
    const { error } = await supabase.from("pitches").update({ raise_config: { ...(current as Record<string, unknown>), income: rows } as never }).eq("id", pitchId);
    setNote(error ? error.message : "Saved.");
  };

  const move = (index: number, direction: -1 | 1) => {
    const next = rows.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row);
    setRows(next);
  };

  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">How it makes money</p>
      <ul className="mt-4 space-y-3">
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`} className="grid gap-2 rounded-2xl bg-[#F4F6F7] p-3 sm:grid-cols-[1fr_1fr_auto]">
            <Input value={row.label} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} className="rounded-2xl" />
            <Input value={row.detail} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, detail: event.target.value } : item))} className="rounded-2xl" />
            <div className="flex flex-wrap items-center gap-2">
              <select value={row.status} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, status: event.target.value as IncomeStatus } : item))} className="h-10 rounded-2xl border border-input bg-background px-3 text-sm">
                {INCOME_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <button type="button" className="text-xs underline" onClick={() => move(index, -1)}>Up</button>
              <button type="button" className="text-xs underline" onClick={() => move(index, 1)}>Down</button>
              <button type="button" className="text-xs underline" onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows([...rows, { label: "New stream", detail: "", status: "Planned" }])}>Add a line</Button>
        <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows(seedIncome(slug))}>Reset to preset</Button>
        <Button type="button" className="rounded-full" onClick={() => { void save(); }}>Save</Button>
      </div>
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}
