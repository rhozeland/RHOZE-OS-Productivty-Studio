/**
 * Talks to the Distribute edge functions and reads the saved import.
 * The token stays in the request body. The page drops it from the address bar after a save.
 */
import { supabase } from "@/integrations/supabase/client";
import type { NormalizedHandoff, PublishInput } from "@/lib/handoff-contract";

export type HandoffBundle = {
  importId: string;
  projectId: string | null;
  status: string;
  pitchUrl: string | null;
  snapshot: NormalizedHandoff;
};

export type HandoffCallError = {
  code: string;
  maskedEmail?: string | null;
  message?: string | null;
};

const inflight = new Map<string, Promise<{ importId: string; projectId: string | null }>>();

async function readInvokeError(error: unknown): Promise<HandoffCallError> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context && typeof (context as Response).json === "function") {
    try {
      const payload = await (context as Response).json();
      if (payload && typeof payload.error === "string") {
        return {
          code: payload.error,
          maskedEmail: typeof payload.masked_email === "string" ? payload.masked_email : null,
          message: typeof payload.message === "string" ? payload.message : null,
        };
      }
    } catch {
      // Non-JSON body. Fall through to a generic code.
    }
  }
  return { code: "import_failed" };
}

/** One in-flight call per token, so a remounted page doesn't spend the link twice. */
export function receiveHandoffToken(token: string) {
  const existing = inflight.get(token);
  if (existing) return existing;
  const promise = (async () => {
    const { data, error } = await supabase.functions.invoke("receive-rhozeland-handoff", {
      body: { token },
    });
    if (error) throw await readInvokeError(error);
    if (!data?.import_id) throw { code: "import_failed" } satisfies HandoffCallError;
    return { importId: String(data.import_id), projectId: data.project_id ? String(data.project_id) : null };
  })().finally(() => {
    inflight.delete(token);
  });
  inflight.set(token, promise);
  return promise;
}

export async function loadHandoffImport(importId: string): Promise<HandoffBundle | null> {
  const { data, error } = await supabase
    .from("rhozeland_handoff_imports")
    .select("id, project_id, status, pitch_url, snapshot")
    .eq("id", importId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.snapshot || typeof data.snapshot !== "object") return null;
  return {
    importId: data.id,
    projectId: data.project_id,
    status: data.status,
    pitchUrl: data.pitch_url,
    snapshot: data.snapshot as unknown as NormalizedHandoff,
  };
}

export async function publishHandoff(importId: string, value: PublishInput) {
  const { data, error } = await supabase.functions.invoke("publish-rhozeland-handoff", {
    body: {
      import_id: importId,
      goal_cad: value.goal_cad,
      deadline_at: value.deadline_at,
      backers_get: value.backers_get,
      tiers: value.tiers,
      tokenize: value.tokenize,
      coin_mint: value.coin_mint,
      ticker: value.ticker,
    },
  });
  if (error) throw await readInvokeError(error);
  if (data?.error) {
    throw {
      code: String(data.error),
      message: typeof data.message === "string" ? data.message : null,
    } satisfies HandoffCallError;
  }
  return {
    projectId: String(data.project_id),
    pitchUrl: String(data.pitch_url),
    pitchPath: String(data.pitch_path),
  };
}

export function isHandoffCallError(error: unknown): error is HandoffCallError {
  return !!error && typeof error === "object" && "code" in error && typeof (error as HandoffCallError).code === "string";
}
