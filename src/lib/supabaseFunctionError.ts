import { FunctionsHttpError } from "@supabase/supabase-js";

type FunctionErrorDetails = {
  message: string;
  code?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object") return false;
  if (value === null) return false;
  return !Array.isArray(value);
}

export async function getFunctionErrorDetails(
  error: unknown,
): Promise<FunctionErrorDetails | null> {
  if (!(error instanceof FunctionsHttpError)) return null;

  let body: unknown;
  try {
    body = await error.context.clone().json();
  } catch {
    return null;
  }

  if (!isRecord(body)) return null;
  if (typeof body.error !== "string") return null;
  return {
    message: body.error,
    code: typeof body.code === "string" ? body.code : undefined,
  };
}
