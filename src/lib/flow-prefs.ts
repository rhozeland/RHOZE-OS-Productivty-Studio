/**
 * Saves Flow feed choices on the signed-in profile.
 * Pulled out of the Flow page so that screen stays a little smaller.
 */
import { supabase } from "@/integrations/supabase/client";

type FlowPref = {
  scope?: "all" | "preferred";
  preferred?: string[];
};

export async function saveFlowPreference(userId: string, next: FlowPref) {
  const patch: { flow_feed_scope?: "all" | "preferred"; flow_preferred_categories?: string[] } = {};
  if (next.scope !== undefined) patch.flow_feed_scope = next.scope;
  if (next.preferred !== undefined) patch.flow_preferred_categories = next.preferred;
  if (Object.keys(patch).length === 0) return;
  await supabase.from("profiles").update(patch).eq("user_id", userId);
}
