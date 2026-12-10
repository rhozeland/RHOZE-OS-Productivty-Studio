/**
 * Call a Rhozeland Backer edge function and surface its error string.
 * The CoinGecko key never travels through this helper.
 */
import { supabase } from "@/integrations/supabase/client";

export async function invokeEdge<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message || "Request failed";
    const context = (error as { context?: unknown }).context;
    if (context && typeof (context as Response).json === "function") {
      try {
        const payload = await (context as Response).json();
        if (payload && typeof payload.error === "string") message = payload.error;
      } catch {
        // Non-JSON body. Keep the generic message.
      }
    } else if (context && typeof context === "object" && "error" in context) {
      const nested = (context as { error?: unknown }).error;
      if (typeof nested === "string" && nested) message = nested;
    }
    throw new Error(message);
  }
  if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

