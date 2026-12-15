/**
 * Stores a brand or investor question and emails the project owner when mail is configured.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  const pitchId = typeof body.pitchId === "string" ? body.pitchId.trim() : "";
  if (body.action === "list") return listQuestions(req, pitchId);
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

async function listQuestions(req: Request, pitchId: string): Promise<Response> {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  if (!pitchId) return jsonResponse({ ok: false }, 400);
  const db = serviceClient();
  const allowed = await ownsPitch(db, pitchId, auth.userId);
  if (!allowed) return jsonResponse({ ok: false }, 403);
  const { data, error } = await db.from("pitch_questions").select("id, asker_email, question, door, created_at").eq("pitch_id", pitchId).order("created_at", { ascending: false }).limit(30);
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  return jsonResponse({ ok: true, questions: data ?? [] });
}

async function ownsPitch(db: ReturnType<typeof serviceClient>, pitchId: string, userId: string): Promise<boolean> {
  const { data: pitch } = await db.from("pitches").select("creator_id").eq("id", pitchId).maybeSingle();
  if (pitch?.creator_id === userId) return true;
  const { data: member } = await db.from("pitch_members").select("role").eq("pitch_id", pitchId).eq("user_id", userId).maybeSingle();
  return member?.role === "owner";
}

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
