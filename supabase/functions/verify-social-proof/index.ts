/**
 * Reads a public profile page and looks for a one-time code.
 * A number the creator types in is never marked verified.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const PLATFORMS = ["instagram", "tiktok", "youtube", "x", "spotify", "website"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ verified: false, reason: "Method not allowed" }, 405);
  const body = await req.json().catch(() => ({}));
  const url = String(body?.url ?? "").trim();
  const code = String(body?.code ?? "").trim();
  const platform = String(body?.platform ?? "");
  if (!PLATFORMS.includes(platform) || !/^https:\/\//i.test(url) || code.length < 6) {
    return jsonResponse({ verified: false, reason: "Add a public https link and use the code we gave you." });
  }
  const checked = new Date().toISOString().slice(0, 10);
  const youtube = await youtubeStats(url);
  const page = await pageHasCode(url, code);
  const verified = page.found || false;
  return jsonResponse({
    verified,
    checked,
    followers: youtube.subscribers,
    views: youtube.views,
    source: verified ? "page" : "unread",
    reason: verified ? "" : page.reason,
  });
});

async function pageHasCode(url: string, code: string): Promise<{ found: boolean; reason: string }> {
  try {
    const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; Rhozeland/1.0)" } });
    if (!response.ok) return { found: false, reason: "That public page could not be read from here." };
    const html = await response.text();
    return { found: html.includes(code), reason: html.includes(code) ? "" : "The code was not on that public page yet." };
  } catch {
    return { found: false, reason: "That public page could not be read from here." };
  }
}

function blankStats(): { subscribers: number | null; views: number | null } {
  return { subscribers: null, views: null };
}

function youtubeHandle(url: string): string {
  return url.match(/youtube\.com\/@([\w.-]+)/i)?.[1] ?? "";
}

function channelStats(payload: { items?: { statistics?: { subscriberCount?: unknown; viewCount?: unknown } }[] }): { subscribers: number | null; views: number | null } {
  const stats = payload?.items?.[0]?.statistics;
  return { subscribers: numberOrNull(stats?.subscriberCount), views: numberOrNull(stats?.viewCount) };
}

async function youtubeStats(url: string): Promise<{ subscribers: number | null; views: number | null }> {
  const key = Deno.env.get("YOUTUBE_API_KEY")?.trim() ?? "";
  const handle = youtubeHandle(url);
  if (!key) return blankStats();
  if (!handle) return blankStats();
  const endpoint = `https://www.googleapis.com/youtube/v3/channels?part=statistics&forHandle=${encodeURIComponent(handle)}&key=${key}`;
  const response = await fetch(endpoint);
  if (!response.ok) return blankStats();
  return channelStats(await response.json());
}

function numberOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
