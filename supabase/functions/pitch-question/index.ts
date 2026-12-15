/**
 * Stores a brand or investor question and emails the project owner when mail is configured.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  const pitchId = typeof body.pitchId === "string" ? body.pitchId.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const door = body.door === "investors" ? "investors" : "brands";
  if (!pitchId || !email.includes("@") || question.length < 8) {
    return jsonResponse({ ok: false, error: "Add an email and a question." }, 400);
  }
  const db = serviceClient();
  const { error } = await db.from("pitch_questions").insert({ pitch_id: pitchId, asker_email: email, question, door });
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  await mailOwner(db, pitchId, email, question).catch(() => undefined);
  return jsonResponse({ ok: true });
});

async function mailOwner(db: ReturnType<typeof serviceClient>, pitchId: string, email: string, question: string) {
  const key = Deno.env.get("RESEND_API_KEY")?.trim() ?? "";
  if (!key) return;
  const { data: pitch } = await db.from("pitches").select("title, creator_id").eq("id", pitchId).maybeSingle();
  if (!pitch?.creator_id) return;
  const owner = await db.auth.admin.getUserById(pitch.creator_id);
  const to = owner.data.user?.email?.trim() ?? "";
  if (!to) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rhozeland <noreply@support.rhozeland.app>",
      to: [to],
      reply_to: email,
      subject: `Question about ${pitch.title || "a project"}`,
      text: question,
    }),
  });
}
