/**
 * The owner names the beats that unlock the money, then saves the whole list.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listMilestones, replaceMilestones } from "@/lib/pitch-db";

type Row = { phase: string; title: string; deliverable: string; targetDate: string; amountCad: string; percent: string };

function fromSaved(pitchId: string): Promise<Row[]> {
  return listMilestones(pitchId).then((list) => list.map((item) => ({
    phase: item.phase,
    title: item.title,
    deliverable: item.deliverable ?? "",
    targetDate: item.target_date ?? "",
    amountCad: item.amount_cad == null ? "" : String(item.amount_cad),
    percent: item.percent_of_goal == null ? "" : String(item.percent_of_goal),
  })));
}

export function MilestoneDesk({ pitchId }: { pitchId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    fromSaved(pitchId).then((next) => { if (live) setRows(next); });
    return () => { live = false; };
  }, [pitchId]);

  const save = async () => {
    try {
      await replaceMilestones(pitchId, rows);
      setNote("Saved.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "The milestones did not save.");
    }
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
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Milestones</p>
      <ul className="mt-4 space-y-3">
        {rows.map((row, index) => (
          <li key={`${row.phase}-${index}`} className="grid gap-2 rounded-2xl bg-[#F4F6F7] p-3">
            <Input value={row.phase} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, phase: event.target.value } : item))} placeholder="Phase" className="rounded-2xl" />
            <Input value={row.title} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, title: event.target.value } : item))} placeholder="What happens" className="rounded-2xl" />
            <Input value={row.deliverable} onChange={(event) => setRows(rows.map((item, i) => i === index ? { ...item, deliverable: event.target.value } : item))} placeholder="Deliverable" className="rounded-2xl" />
            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" className="underline" onClick={() => move(index, -1)}>Up</button>
              <button type="button" className="underline" onClick={() => move(index, 1)}>Down</button>
              <button type="button" className="underline" onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows([...rows, { phase: "Next", title: "", deliverable: "", targetDate: "", amountCad: "", percent: "" }])}>Add a milestone</Button>
        <Button type="button" className="rounded-full" onClick={() => { void save(); }}>Save milestones</Button>
      </div>
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}
