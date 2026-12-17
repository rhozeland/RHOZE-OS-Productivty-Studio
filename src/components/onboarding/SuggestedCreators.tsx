/**
 * A short list of public creators with a Follow toggle, used in Supporter
 * onboarding. Following is optional and can be undone in place.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Creator = { user_id: string; display_name: string | null; username: string | null; avatar_url: string | null; headline: string | null };

const SuggestedCreators = ({ limit }: { limit: number }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const followingKey = ["onboarding-following", user?.id];

  const creators = useQuery({
    queryKey: ["onboarding-suggested-creators", limit, user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, display_name, username, avatar_url, headline")
        .eq("user_type", "creator")
        .eq("is_public", true)
        .not("display_name", "is", null)
        .neq("user_id", user?.id ?? "00000000-0000-0000-0000-000000000000")
        .order("featured_pin_until", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as Creator[];
    },
  });

  const following = useQuery({
    queryKey: followingKey,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("follows").select("following_id").eq("follower_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((row) => row.following_id);
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ id, follow }: { id: string; follow: boolean }) => {
      if (!user) throw new Error("Sign in to follow creators.");
      const request = follow
        ? supabase.from("follows").insert({ follower_id: user.id, following_id: id })
        : supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", id);
      const { error } = await request;
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: followingKey }),
    onError: (error) => toast.error((error as Error).message || "That didn't save. Try again."),
  });

  if (creators.isLoading) return <p className="text-center text-xs text-muted-foreground">Finding creators…</p>;
  if (creators.isError) return <p className="text-center text-xs text-muted-foreground">Creators couldn't load right now. You can follow them later from Home.</p>;
  if (!creators.data?.length) return <p className="text-center text-xs text-muted-foreground">No creators to suggest yet. You'll find them on Home.</p>;

  return (
    <ul className="space-y-2">
      {creators.data.map((creator) => {
        const followed = following.data?.includes(creator.user_id) ?? false;
        const name = creator.display_name || creator.username || "Creator";
        return (
          <li key={creator.user_id} className="flex items-center gap-3 rounded-2xl border border-border bg-background/60 px-3 py-2.5">
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted flex items-center justify-center text-sm text-muted-foreground">
              {creator.avatar_url ? <img src={creator.avatar_url} alt="" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">{name}</span>
              {creator.headline && <span className="block truncate text-xs text-muted-foreground">{creator.headline}</span>}
            </span>
            <button
              type="button"
              aria-pressed={followed}
              aria-label={`${followed ? "Unfollow" : "Follow"} ${name}`}
              disabled={toggle.isPending}
              onClick={() => toggle.mutate({ id: creator.user_id, follow: !followed })}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                followed ? "bg-foreground text-background border-foreground" : "bg-background/60 text-foreground border-border hover:bg-background",
              )}
            >
              {followed ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {followed ? "Following" : "Follow"}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

export default SuggestedCreators;
