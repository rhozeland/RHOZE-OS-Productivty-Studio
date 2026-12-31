/** Merge snapshot file rows with signed handoff-files download links. */
import { httpsUrl, list, rec, text, type Rec } from "./rhozeland-import-parse.ts";

export type ImportFile = {
  id?: string;
  name?: string;
  kind?: string;
  url?: string | null;
  size?: number | null;
  open_on_rhozeland?: boolean;
};

function fileSize(row: Rec): number | null {
  const size = Number(row.size ?? row.size_bytes);
  if (!Number.isFinite(size)) return null;
  return size;
}

function fileFrom(row: Rec): ImportFile {
  return {
    id: text(row.id) || undefined,
    name: text(row.name) || "File",
    kind: text(row.kind) || "file",
    url: httpsUrl(row.url),
    size: fileSize(row),
    open_on_rhozeland: row.open_on_rhozeland === true,
  };
}

function pickName(item: ImportFile, prev?: ImportFile): string {
  if (item.name) return item.name;
  if (prev?.name) return prev.name;
  return "File";
}

function pickKind(item: ImportFile, prev?: ImportFile): string {
  if (item.kind) return item.kind;
  if (prev?.kind) return prev.kind;
  return "file";
}

function mergeFile(prev: ImportFile | undefined, item: ImportFile): ImportFile {
  return {
    id: item.id ?? prev?.id,
    name: pickName(item, prev),
    kind: pickKind(item, prev),
    url: item.url ?? prev?.url ?? null,
    size: item.size ?? prev?.size ?? null,
    open_on_rhozeland: Boolean(item.open_on_rhozeland || prev?.open_on_rhozeland),
  };
}

function addFile(byId: Map<string, ImportFile>, extras: ImportFile[], row: Rec) {
  const item = fileFrom(row);
  if (!item.id) {
    extras.push(item);
    return;
  }
  byId.set(item.id, mergeFile(byId.get(item.id), item));
}

/** Prefer signed download links from handoff-files, and keep snapshot rows that files omitted. */
export function mergeImportFiles(snapshot: Rec, filesPayload: Rec): ImportFile[] {
  const byId = new Map<string, ImportFile>();
  const extras: ImportFile[] = [];
  for (const row of list(snapshot.files)) addFile(byId, extras, rec(row));
  for (const row of list(filesPayload.files)) addFile(byId, extras, rec(row));
  return [...byId.values(), ...extras].slice(0, 40);
}
