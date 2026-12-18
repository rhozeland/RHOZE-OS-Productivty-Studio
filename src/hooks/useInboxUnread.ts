import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

/** Unread DMs plus pending inquiries. Same count the bell-style inbox dot uses. */
export function useInboxUnread() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["sidebar-inbox-unread", user?.id],
    enabled: !!user,
    refetchInterval: 30000,
    queryFn: async () => {
      const sb: any = supabase;
      const [msgs, inq] = await Promise.all([
        sb.from("messages").select("id", { count: "exact", head: true })
          .eq("receiver_id", user!.id).eq("read", false),
        sb.from("listing_inquiries").select("id", { count: "exact", head: true })
          .eq("receiver_id", user!.id).eq("status", "pending"),
      ]);
      return (msgs.count ?? 0) + (inq.count ?? 0);
    },
  });
}
