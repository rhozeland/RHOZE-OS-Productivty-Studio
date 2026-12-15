/**
 * Questions people sent from the deal room. The owner writes an answer and puts it on the public page.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type QuestionRow = {
  id: string;
  asker_email: string;
  question: string;
  door: string;
  answer: string | null;
  published: boolean;
};

export function QuestionInbox({ pitchId }: { pitchId: string }) {
  const client = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const questions = useQuery({
    queryKey: ["pitch-questions", pitchId],
    queryFn: () => loadQuestions(pitchId),
  });
  const rows = questions.data ?? [];
  const publish = async (row: QuestionRow) => {
    const message = await sendAnswer(pitchId, row.id, drafts[row.id] ?? row.answer ?? "");
    setNote(message);
    if (message !== "On the public page.") return;
    await client.invalidateQueries({ queryKey: ["pitch-questions", pitchId] });
  };
  return (
    <section className="rounded-[28px] bg-white p-6 shadow-sm ring-1 ring-[#231F20]/10">
      <h2 className="font-display text-2xl">Questions</h2>
      {rows.length === 0 && <p className="mt-3 text-sm font-light text-[#231F20]/60">No questions yet.</p>}
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <QuestionCard key={row.id} row={row} draft={drafts[row.id] ?? row.answer ?? ""} onDraft={(value) => setDrafts({ ...drafts, [row.id]: value })} onPublish={() => { void publish(row); }} />
        ))}
      </ul>
      {note && <p className="mt-3 text-sm">{note}</p>}
    </section>
  );
}

function QuestionCard({ row, draft, onDraft, onPublish }: { row: QuestionRow; draft: string; onDraft: (value: string) => void; onPublish: () => void }) {
  return (
    <li className="rounded-2xl bg-[#F4F6F7] px-4 py-3 text-sm">
      <p>{row.question}</p>
      <p className="mt-1 text-xs text-[#231F20]/50">{row.asker_email} · {row.door}{row.published ? " · On the public page" : ""}</p>
      <div className="mt-3 flex gap-2">
        <Input value={draft} onChange={(event) => onDraft(event.target.value)} placeholder="Your answer" className="rounded-2xl bg-white" />
        <Button type="button" className="rounded-full" disabled={draft.trim().length < 2} onClick={onPublish}>Publish</Button>
      </div>
    </li>
  );
}

async function sendAnswer(pitchId: string, questionId: string, draft: string): Promise<string> {
  const answer = draft.trim();
  if (answer.length < 2) return "Write an answer first.";
  const { data, error } = await supabase.functions.invoke("pitch-question", { body: { action: "publish", pitchId, questionId, answer } });
  if (error) return "That answer did not publish.";
  if (!data?.ok) return typeof data?.error === "string" ? data.error : "That answer did not publish.";
  return "On the public page.";
}

async function loadQuestions(pitchId: string): Promise<QuestionRow[]> {
  const { data, error } = await supabase.functions.invoke("pitch-question", { body: { action: "list", pitchId } });
  if (error || !data?.questions) return [];
  return data.questions as QuestionRow[];
}
