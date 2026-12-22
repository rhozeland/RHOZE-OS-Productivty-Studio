import { supabase } from "@/integrations/supabase/client";
import { resolveStorageUrl, uploadAndGetUrl } from "@/lib/storage-utils";
import { buildSmartboardFilePath, SMARTBOARD_BUCKET } from "@/lib/smartboard-paths";
import { MEDIA_ALLOWLIST, validateUpload } from "@/lib/upload-allowlist";
import type { WorkspaceProject } from "@/lib/workspace-projects";

export type BoardItem = {
  id: string; smartboard_id: string; user_id: string; content_type: string;
  title: string | null; content: string | null; link_url: string | null; file_url: string | null;
  position_x: number | null; position_y: number | null; item_width: number | null; item_height: number | null;
};
export const BOARD_SIZE = { width: 2400, height: 1800 };
export function canEditWorkspaceBoard(editable: boolean, boardOwner: string | undefined, userId: string | undefined) {
  return editable && !!userId && boardOwner === userId;
}
export function boardRect(item: Partial<BoardItem>, index = 0) {
  const w = Math.max(160, Math.min(800, item.item_width || 280));
  const h = Math.max(140, Math.min(900, item.item_height || 300));
  return { x: Math.max(0, Math.min(BOARD_SIZE.width - w, item.position_x ?? 40 + (index % 5) * 320)),
    y: Math.max(0, Math.min(BOARD_SIZE.height - h, item.position_y ?? 40 + Math.floor(index / 5) * 340)), w, h };
}
export function inspirationUrl(input: string) {
  const value = input.trim();
  try {
    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(value);
    const url = new URL(hasScheme ? value : `https://${value}`);
    if (!["https:", "http:"].includes(url.protocol) || !url.hostname.includes(".") || /\s/.test(value)) throw new Error();
    return url.href;
  } catch {
    throw new Error("Enter a website address, like www.rhozeland.com or https://rhozeland.com.");
  }
}
export function boardMediaType(file: File) {
  const verdict = validateUpload(file, { ...MEDIA_ALLOWLIST, maxBytes: 20 * 1024 * 1024 });
  if (!verdict.ok) throw new Error(verdict.reason);
  if (verdict.resolvedMime.startsWith("image/")) return "image";
  if (verdict.resolvedMime.startsWith("video/")) return "video";
  throw new Error("Choose a picture or video, up to 20MB.");
}
export async function loadWorkspaceBoards(project: WorkspaceProject) {
  if (project.kind === "draft") return [];
  const links = project.kind === "project"
    ? await supabase.from("project_smartboards").select("smartboard_id").eq("project_id", project.id)
    : await supabase.from("pitch_smartboards").select("smartboard_id").eq("pitch_id", project.id);
  if (links.error) throw links.error;
  const ids = links.data.map((row) => row.smartboard_id);
  if (!ids.length) return [];
  const { data, error } = await supabase.from("smartboards").select("id,title,user_id,is_public").in("id", ids).order("created_at");
  if (error) throw error;
  return data;
}
export async function loadBoardItems(id: string): Promise<BoardItem[]> {
  const { data, error } = await supabase.from("smartboard_items").select("*").eq("smartboard_id", id).order("created_at");
  if (error) throw error;
  return Promise.all(data.map(async (item) => ({ ...item, file_url: item.file_url ? await resolveStorageUrl(item.file_url) : null })));
}
export async function addBoardInspiration(boardId: string, userId: string, input: { kind: "note" | "link" | "upload"; text: string; title: string; file?: File }, index: number) {
  let file_url: string | null = null;
  let content_type: string = input.kind;
  let path: string | null = null;
  const link_url = input.kind === "link" ? inspirationUrl(input.text) : null;
  if (input.kind === "note" && !input.text.trim()) throw new Error("Write a note first.");
  if (input.kind === "upload") {
    if (!input.file) throw new Error("Choose a picture or video.");
    content_type = boardMediaType(input.file);
    path = buildSmartboardFilePath(boardId, userId, input.file, { kind: "item" });
    const uploaded = await uploadAndGetUrl(SMARTBOARD_BUCKET, path, input.file);
    if (uploaded.error) throw new Error(uploaded.error);
    file_url = uploaded.url;
  }
  const rect = boardRect({}, index);
  const { error } = await supabase.from("smartboard_items").insert({ smartboard_id: boardId, user_id: userId, content_type,
    title: input.title.trim() || input.file?.name || null, content: input.kind === "note" ? input.text.trim() : null,
    link_url, file_url, position_x: rect.x, position_y: rect.y, item_width: rect.w, item_height: rect.h });
  if (error) {
    if (path) await supabase.storage.from(SMARTBOARD_BUCKET).remove([path]);
    throw error;
  }
}