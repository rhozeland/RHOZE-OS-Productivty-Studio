/**
 * Stores a brand or investor question and emails the project owner when mail is configured.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const body = await req.json().catch(() => ({}));
  return routeQuestion(req, body);
});

function routeQuestion(req: Request, body: Record<string, unknown>): Promise<Response> {
  const pitchId = text(body.pitchId);
  if (body.action === "list") return listQuestions(req, pitchId);
  if (body.action === "published") return publishedFaq(pitchId);
  if (body.action === "publish") return publishAnswer(req, pitchId, text(body.questionId), text(body.answer));
  return storeQuestion(pitchId, text(body.email), text(body.question), body.door === "investors" ? "investors" : "brands");
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

async function storeQuestion(pitchId: string, email: string, question: string, door: string): Promise<Response> {
  if (!pitchId) return jsonResponse({ ok: false, error: "Add an email and a question." }, 400);
  if (!email.includes("@")) return jsonResponse({ ok: false, error: "Add an email and a question." }, 400);
  if (question.length < 8) return jsonResponse({ ok: false, error: "Add an email and a question." }, 400);
  const db = serviceClient();
  const { error } = await db.from("pitch_questions").insert({ pitch_id: pitchId, asker_email: email, question, door });
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  await mailOwner(db, pitchId, email, question).catch(() => undefined);
  return jsonResponse({ ok: true });
}

async function listQuestions(req: Request, pitchId: string): Promise<Response> {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  if (!pitchId) return jsonResponse({ ok: false }, 400);
  const db = serviceClient();
  const allowed = await ownsPitch(db, pitchId, auth.userId);
  if (!allowed) return jsonResponse({ ok: false }, 403);
  const { data, error } = await db.from("pitch_questions").select("id, asker_email, question, door, answer, published, created_at").eq("pitch_id", pitchId).order("created_at", { ascending: false }).limit(30);
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  return jsonResponse({ ok: true, questions: data ?? [] });
}

async function publishedFaq(pitchId: string): Promise<Response> {
  if (!pitchId) return jsonResponse({ ok: false }, 400);
  const db = serviceClient();
  const { data, error } = await db.from("pitch_questions").select("question, answer").eq("pitch_id", pitchId).eq("published", true).order("created_at", { ascending: true }).limit(20);
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  return jsonResponse({ ok: true, faq: faqRows(data ?? []) });
}

function faqRows(rows: { question?: string | null; answer?: string | null }[]): { q: string; a: string }[] {
  return rows.flatMap((row) => {
    const q = (row.question ?? "").trim();
    const a = (row.answer ?? "").trim();
    if (!q) return [];
    if (!a) return [];
    return [{ q, a }];
  });
}

function answerMissing(pitchId: string, questionId: string, answer: string): boolean {
  if (!pitchId) return true;
  if (!questionId) return true;
  return answer.length < 2;
}

async function publishAnswer(req: Request, pitchId: string, questionId: string, answer: string): Promise<Response> {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  if (answerMissing(pitchId, questionId, answer)) return jsonResponse({ ok: false, error: "Write an answer first." }, 400);
  const db = serviceClient();
  const allowed = await ownsPitch(db, pitchId, auth.userId);
  if (!allowed) return jsonResponse({ ok: false }, 403);
  const { data, error } = await db.from("pitch_questions").update({ answer, published: true }).eq("id", questionId).eq("pitch_id", pitchId).select("id").maybeSingle();
  if (error) return jsonResponse({ ok: false, error: error.message }, 500);
  if (!data) return jsonResponse({ ok: false, error: "That question is not on this project." }, 404);
  return jsonResponse({ ok: true });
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
