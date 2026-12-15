/**
 * Pitch ids the signed-in person may manage.
 * Owner, manager, and editor qualify. A viewer does not. Guests get an empty set.
 */
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { canOpenStudio } from "@/lib/pitch-studio";

export function useManageablePitches() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["pitch-manage-ids", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const ids = new Set<string>();
      if (!user?.id) return ids;
      const [members, owned] = await Promise.all([
        supabase.from("pitch_members").select("pitch_id, role").eq("user_id", user.id),
        supabase.from("pitches").select("id").eq("creator_id", user.id),
      ]);
      // A failed read hides Manage. It never shows the link to the wrong person.
      if (!members.error) {
        for (const row of members.data ?? []) {
          if (canOpenStudio(row.role)) ids.add(row.pitch_id);
        }
      }
      if (!owned.error) {
        for (const row of owned.data ?? []) ids.add(row.id);
      }
      return ids;
    },
  });
}
