/**
 * Answers the owner publishes sit under the questions already written for the room.
 */
import { supabase } from "@/integrations/supabase/client";

export type PublicFaq = { q: string; a: string };

export async function loadPublishedFaq(pitchId: string): Promise<PublicFaq[]> {
  const { data, error } = await supabase.functions.invoke("pitch-question", { body: { action: "published", pitchId } });
  if (error || !Array.isArray(data?.faq)) return [];
  return data.faq.flatMap((item: { q?: unknown; a?: unknown }) => cleanFaq(item));
}

function cleanFaq(item: { q?: unknown; a?: unknown }): PublicFaq[] {
  if (typeof item?.q !== "string" || typeof item?.a !== "string") return [];
  const q = item.q.trim();
  const a = item.a.trim();
  if (!q) return [];
  if (!a) return [];
  return [{ q, a }];
}

export function mergeFaq(base: PublicFaq[], extra: PublicFaq[]): PublicFaq[] {
  const seen = new Set(base.map((item) => item.q));
  return [...base, ...extra.filter((item) => keepFaq(item, seen))];
}

function keepFaq(item: PublicFaq, seen: Set<string>): boolean {
  if (!item.q.trim()) return false;
  if (!item.a.trim()) return false;
  return !seen.has(item.q);
}
