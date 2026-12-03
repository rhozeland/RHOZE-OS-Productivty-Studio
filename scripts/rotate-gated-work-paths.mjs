#!/usr/bin/env node
/**
 * Moves every file in the `gated-works` bucket that was created before the
 * token-access migration went live to a new path, so links to those files
 * that were signed before then stop working.
 *
 * Why: signed storage URLs can't be revoked, and a signed link names the
 * file's path. Until 20261203100300_invalidate_revoked_token_grants, token
 * holders could sign their own links to gated files, with any lifetime. That
 * migration stops new ones; moving the files ends the old ones. This includes
 * files no work points at any more (uploads a creator replaced), because old
 * links to those still work too.
 *
 * --before is when that migration was deployed. Files created before it are
 * moved; newer files, including this script's own copies, are left alone, so
 * running it again only finishes what an earlier run left behind.
 *
 * Each file is copied to "<owner>/<hash of old path>.<ext>" (one copy per
 * owner whose works use it), those works are pointed at the copy, and the old
 * file is deleted once no work uses it. A file no work uses is moved within
 * its folder, so the creator keeps the upload. New paths follow from old
 * ones, so a run also repairs a work that a creator pointed back at a moved
 * file (by saving an editor that was opened before the move). Knowing a new
 * path grants nothing: since that migration only owners and subscribers can
 * sign links to gated files.
 *
 * Usage (dry run first, then --apply, at a quiet time):
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<key> \
 *     node scripts/rotate-gated-work-paths.mjs --before <ISO time> [--apply]
 *
 * The target comes only from those two variables, never from the app's .env
 * files, so it can't run against a project by accident.
 */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

export const BUCKET = "gated-works";
const PAGE_SIZE = 500;
// The dashboard creates this marker file in empty folders; it isn't content.
const FOLDER_PLACEHOLDER = ".emptyFolderPlaceholder";

const folderOf = (path) => (path.includes("/") ? path.split("/")[0] : "");

const fileNameOf = (path) => path.split("/").pop() ?? "";

// A moved file's name, whichever folder it lands in. The same old path always
// gives the same name, so a rerun finds the copies an earlier run made.
function rotatedName(oldPath) {
  const fileName = fileNameOf(oldPath);
  const dot = fileName.lastIndexOf(".");
  const extension = dot > 0 ? fileName.slice(dot) : "";
  return createHash("sha256").update(oldPath).digest("hex").slice(0, 32) + extension;
}

// The owner's folder comes first: storage policies and
// validate_works_gating_path require "<user_id>/...".
export function rotatedPath(owner, oldPath) {
  const name = rotatedName(oldPath);
  return owner ? `${owner}/${name}` : name;
}

// An earlier run already copied this file (and then couldn't delete it).
// `names` holds the file names in the bucket.
const copiedBefore = (names, oldPath) => names.has(rotatedName(oldPath));

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/**
 * Works what a run must do from the bucket's files ([{ path, createdAt }])
 * and the works that name a gated file ([{ id, user_id, gating }]).
 */
export function planRotation({ files, works, before }) {
  const existing = new Set(files.map((file) => file.path));
  const usedBy = groupBy(
    works.filter((work) => typeof work.gating?.gated_path === "string" && work.gating.gated_path !== ""),
    (work) => work.gating.gated_path,
  );
  // A file without a creation time counts as old: moving a new file costs
  // little, while skipping an old one would leave its links working.
  const toMove = files
    .filter((file) => !file.createdAt || new Date(file.createdAt) < before)
    .map((file) => file.path)
    .sort();

  const repairs = [];
  const missing = [];
  for (const [path, pathWorks] of usedBy) {
    if (existing.has(path)) continue;
    for (const work of pathWorks) {
      const newPath = rotatedPath(work.user_id, path);
      if (existing.has(newPath)) repairs.push({ work, oldPath: path, newPath });
      else missing.push({ workId: work.id, path });
    }
  }
  const names = new Set(files.map((file) => fileNameOf(file.path)));
  return { existing, names, usedBy, toMove, repairs, missing };
}

/**
 * Runs the rotation through `store`:
 *   listFiles() → [{ path, createdAt }]
 *   listGatedWorks() → [{ id, user_id, gating }]
 *   copyFile(from, to) / removeFile(path) → { error }
 *   repointWork(workId, oldPath, newPath) → { status, error } where status is
 *     "moved"     — the work now uses newPath
 *     "elsewhere" — the work no longer uses oldPath (its creator changed it)
 *     "failed"    — the work may still use oldPath
 * Returns { files, moved, repaired, missing, failures }.
 */
export async function rotateGatedFiles({ store, before, apply = false, log = () => {} }) {
  const [files, works] = await Promise.all([store.listFiles(), store.listGatedWorks()]);
  const plan = planRotation({ files, works, before });
  const summary = {
    files: plan.toMove.length,
    moved: 0,
    repaired: 0,
    missing: plan.missing,
    failures: [],
  };
  for (const { workId, path } of plan.missing) {
    log(`work ${workId} points at a file that doesn't exist: ${path}`);
  }

  if (!apply) {
    for (const path of plan.toMove) {
      log(`would move ${path} (used by ${(plan.usedBy.get(path) ?? []).length} work(s))`);
    }
    for (const { work, oldPath, newPath } of plan.repairs) {
      log(`would repair work ${work.id}: ${oldPath} → ${newPath}`);
    }
    return summary;
  }

  for (const { work, oldPath, newPath } of plan.repairs) {
    const result = await store.repointWork(work.id, oldPath, newPath);
    if (result.status === "moved") {
      summary.repaired += 1;
      log(`repaired work ${work.id}: ${oldPath} → ${newPath}`);
    } else if (result.status === "failed") {
      summary.failures.push({ path: oldPath, step: "repair", message: failureMessage(result) });
    }
  }

  for (const path of plan.toMove) {
    const failure = await moveFile(store, plan, path);
    if (failure) {
      summary.failures.push({ path, ...failure });
      log(`FAILED ${path} at ${failure.step}: ${failure.message}`);
    } else {
      summary.moved += 1;
      log(`moved ${path}`);
    }
  }
  return summary;
}

const failureMessage = (result) => result.error?.message ?? "could not update the work";

async function moveFile(store, plan, oldPath) {
  const works = plan.usedBy.get(oldPath) ?? [];
  if (works.length === 0 && copiedBefore(plan.names, oldPath)) {
    // An earlier run copied it and repointed its works but couldn't delete
    // it; copying it again would only leave a stray duplicate.
    return deleteOld(store, plan, oldPath);
  }
  const owners = works.length > 0
    ? [...groupBy(works, (work) => work.user_id)]
    : [[folderOf(oldPath), []]];

  let failure = null;
  for (const [owner, ownerWorks] of owners) {
    const newPath = rotatedPath(owner, oldPath);
    // Every owner gets a turn even after one fails.
    const result = await moveForOwner(store, plan.existing, oldPath, newPath, ownerWorks);
    failure ??= result;
  }
  // Some work may still use the old file, so it stays until a rerun.
  if (failure) return failure;
  return deleteOld(store, plan, oldPath);
}

async function deleteOld(store, plan, oldPath) {
  const removed = await store.removeFile(oldPath);
  if (removed.error) return { step: "delete", message: removed.error.message };
  plan.existing.delete(oldPath);
  return null;
}

// Copies the file into one owner's folder and points their works at it.
// Returns a failure while any of those works may still use the old file.
async function moveForOwner(store, existing, oldPath, newPath, works) {
  const created = !existing.has(newPath);
  if (created) {
    const copied = await store.copyFile(oldPath, newPath);
    if (copied.error) return { step: "copy", message: copied.error.message };
    existing.add(newPath);
  }

  let moved = 0;
  let failed = null;
  for (const work of works) {
    const result = await store.repointWork(work.id, oldPath, newPath);
    if (result.status === "moved") moved += 1;
    else if (result.status === "failed") failed ??= result;
    // "elsewhere": the work no longer uses the old file; nothing to do.
  }
  // A copy made for works that all ended up elsewhere is unused. If removing
  // it fails it stays in the owner's own folder, unused, which is harmless.
  if (created && works.length > 0 && moved === 0) {
    const removed = await store.removeFile(newPath);
    if (!removed.error) existing.delete(newPath);
  }
  return failed ? { step: "repoint", message: failureMessage(failed) } : null;
}

// Any key other than the service role lists this private bucket as empty,
// without an error, which would read as "nothing to move". Only the service
// role can look the bucket up, so check that first.
export async function assertServiceAccess(supabase) {
  const { error } = await supabase.storage.getBucket(BUCKET);
  if (error) {
    throw new Error(
      `this key can't see the ${BUCKET} bucket (${error.message}). Use the project's service role key, not the anon or publishable key.`,
    );
  }
}

// supabase-js implementation of the store, using the service role.
export function supabaseStore(supabase) {
  const storage = supabase.storage.from(BUCKET);

  async function listFolder(prefix, files) {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await storage.list(prefix, {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Could not list ${prefix || "the bucket"}: ${error.message}`);
      for (const entry of data) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        // Folders come back without an id.
        if (entry.id === null) await listFolder(path, files);
        else if (entry.name !== FOLDER_PLACEHOLDER) {
          files.push({ path, createdAt: entry.created_at });
        }
      }
      if (data.length < PAGE_SIZE) return files;
    }
  }

  return {
    listFiles: () => listFolder("", []),
    async listGatedWorks() {
      const works = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await supabase
          .from("works")
          .select("id, user_id, gating")
          .not("gating->>gated_path", "is", null)
          .order("id")
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw new Error(`Could not list gated works: ${error.message}`);
        works.push(...data);
        if (data.length < PAGE_SIZE) return works;
      }
    },
    copyFile: (from, to) => storage.copy(from, to),
    removeFile: (path) => storage.remove([path]),
    async repointWork(workId, oldPath, newPath) {
      // Re-read just before writing, so a creator's recent change to other
      // gating settings isn't replaced by what the listing saw.
      const current = await supabase
        .from("works")
        .select("gating")
        .eq("id", workId)
        .maybeSingle();
      if (current.error) return { status: "failed", error: current.error };
      const gating = current.data?.gating;
      if (gating?.gated_path !== oldPath) return { status: "elsewhere" };

      const { data, error } = await supabase
        .from("works")
        .update({ gating: { ...gating, gated_path: newPath } })
        .eq("id", workId)
        .eq("gating->>gated_path", oldPath)
        .select("id");
      if (error) return { status: "failed", error };
      // No row matched: it changed between the read and the update. Treat it
      // as still using the old file; a rerun sorts it out.
      return { status: data.length === 1 ? "moved" : "failed" };
    },
  };
}

function parseBefore(args) {
  const index = args.indexOf("--before");
  const value = index >= 0 ? args[index + 1] : undefined;
  const before = new Date(value ?? "");
  if (!value || Number.isNaN(before.getTime())) {
    throw new Error("--before <ISO time> is required: when 20261203100300_invalidate_revoked_token_grants was deployed.");
  }
  if (before > new Date()) throw new Error("--before must be in the past.");
  return before;
}

function report(summary, apply) {
  console.log(
    `${summary.files} file(s) created before the cutoff; ` +
      (apply
        ? `${summary.moved} moved, ${summary.repaired} work(s) repaired, ${summary.failures.length} failed.`
        : "run again with --apply to move them."),
  );
  if (summary.missing.length > 0) {
    console.log(`${summary.missing.length} work(s) point at files that don't exist and can't be repaired (listed above).`);
  }
  if (summary.failures.length > 0) {
    console.error("Some steps failed (listed above). A file that failed to move is still in place and old links to it still work; a failed repair leaves that work pointing at a missing file. Fix the cause and run again with the same --before.");
    process.exitCode = 1;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/rotate-gated-work-paths.mjs --before <ISO time> [--apply]");
    return;
  }
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the target project.");
  }
  const before = parseBefore(args);
  const apply = args.includes("--apply");

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await assertServiceAccess(supabase);

  console.log(
    `${apply ? "Moving" : "Dry run, nothing will change. Would move"} gated files created before ${before.toISOString()} on ${url}`,
  );
  const summary = await rotateGatedFiles({
    store: supabaseStore(supabase),
    before,
    apply,
    log: (line) => console.log(`  ${line}`),
  });
  report(summary, apply);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}
