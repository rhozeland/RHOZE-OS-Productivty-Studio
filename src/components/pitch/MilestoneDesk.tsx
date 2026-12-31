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

function blankMilestone(): Row {
  return { phase: "Next", title: "", deliverable: "", targetDate: "", amountCad: "", percent: "" };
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

  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Milestones</p>
      <ul className="mt-4 space-y-3">
        {rows.map((row, index) => (
          <MilestoneEditor key={`${row.phase}-${index}`} row={row} index={index} rows={rows} onRows={setRows} />
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => setRows([...rows, blankMilestone()])}>Add a milestone</Button>
        <Button type="button" className="rounded-full" onClick={() => { void save(); }}>Save milestones</Button>
      </div>
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}

function MilestoneEditor({ row, index, rows, onRows }: { row: Row; index: number; rows: Row[]; onRows: (rows: Row[]) => void }) {
  const patch = (next: Partial<Row>) => onRows(rows.map((item, i) => i === index ? { ...item, ...next } : item));
  const move = (direction: -1 | 1) => {
    const next = rows.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onRows(next);
  };
  return (
    <li className="grid gap-2 rounded-2xl bg-[#F4F6F7] p-3">
      <Input value={row.phase} onChange={(event) => patch({ phase: event.target.value })} placeholder="Phase" className="rounded-2xl" />
      <Input value={row.title} onChange={(event) => patch({ title: event.target.value })} placeholder="What happens" className="rounded-2xl" />
      <Input value={row.deliverable} onChange={(event) => patch({ deliverable: event.target.value })} placeholder="Deliverable" className="rounded-2xl" />
      <div className="flex flex-wrap gap-2 text-xs">
        <button type="button" className="underline" onClick={() => move(-1)}>Up</button>
        <button type="button" className="underline" onClick={() => move(1)}>Down</button>
        <button type="button" className="underline" onClick={() => onRows(rows.filter((_, i) => i !== index))}>Remove</button>
      </div>
    </li>
  );
}
