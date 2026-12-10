/**
 * Auth for Rhozeland Backer functions.
 * The gateway JWT check is left off in config.toml. This file does the check.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse } from "./cors.ts";

export type ServiceClient = ReturnType<typeof createClient>;

export async function requireUser(req: Request): Promise<{ userId: string } | { response: Response }> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { response: jsonResponse({ error: "Sign in to use Rhozeland Backer." }, 401) };
  }

  const supabaseUser = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: authHeader } } },
  );

  const { data, error } = await supabaseUser.auth.getUser();
  if (error || !data.user) {
    return { response: jsonResponse({ error: "Sign in to use Rhozeland Backer." }, 401) };
  }
  return { userId: data.user.id };
}

export function serviceClient(): ServiceClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
}

/** Supabase injects this only inside the function. Never return it. */
export function coinGeckoKey(): string | null {
  const key = Deno.env.get("COINGECKO_API_KEY")?.trim() ?? "";
  return key.length > 0 ? key : null;
}

