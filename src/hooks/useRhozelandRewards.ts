/**
 * Reads the linked rhozeland.com profile and points.
 * Demo mode uses the sample person so the screen can be reviewed before secrets exist.
 */
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { DEMO_APP_CREDITS, DEMO_SNAPSHOT } from "@/lib/handoff-demo";
import type { HandoffLedgerEntry } from "@/lib/handoff-contract";

export type RhozelandRewardsView = {
  displayName: string;
  username: string | null;
  email: string;
  headline: string | null;
  location: string | null;
  bio: string | null;
  appCredits: number;
  pointsBalance: number;
  combined: number;
  ledger: HandoffLedgerEntry[];
  demo: boolean;
};

const demoView = (): RhozelandRewardsView => {
  const profile = DEMO_SNAPSHOT.profile;
  const points = DEMO_SNAPSHOT.rewards.balance;
  return {
    displayName: profile.display_name,
    username: profile.username,
    email: profile.email,
    headline: profile.headline,
    location: profile.location,
    bio: profile.bio,
    appCredits: DEMO_APP_CREDITS,
    pointsBalance: points,
    combined: DEMO_APP_CREDITS + points,
    ledger: DEMO_SNAPSHOT.rewards.ledger,
    demo: true,
  };
};

export function useRhozelandRewards(forceDemo = false) {
  const [params] = useSearchParams();
  const demo = forceDemo || params.get("demo") === "1";
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ["rhozeland-link", user?.id],
    enabled: !!user && !demo,
    queryFn: async (): Promise<RhozelandRewardsView | null> => {
      const [{ data: link }, { data: credits }, { data: ledger }] = await Promise.all([
        supabase.from("rhozeland_account_links").select("*").eq("user_id", user!.id).maybeSingle(),
        supabase.from("user_credits").select("balance").eq("user_id", user!.id).maybeSingle(),
        supabase
          .from("rhozeland_points_ledger")
          .select("source_ref, amount, reason, occurred_at, balance_after")
          .eq("user_id", user!.id)
          .order("occurred_at", { ascending: false })
          .limit(8),
      ]);
      if (!link) return null;
      const appCredits = Number(credits?.balance ?? 0);
      const pointsBalance = Number(link.points_balance ?? 0);
      return {
        displayName: link.display_name || link.email,
        username: link.username,
        email: link.email,
        headline: link.headline,
        location: link.location,
        bio: link.bio,
        appCredits,
        pointsBalance,
        combined: appCredits + pointsBalance,
        ledger: (ledger ?? []).map((row) => ({
          id: row.source_ref || row.reason,
          amount: Number(row.amount),
          reason: row.reason,
          occurred_at: row.occurred_at,
          balance_after: row.balance_after == null ? null : Number(row.balance_after),
        })),
        demo: false,
      };
    },
  });

  if (demo) return { status: "demo" as const, view: demoView(), isLoading: false };
  if (!user) return { status: "signed_out" as const, view: null, isLoading: false };
  if (query.isLoading) return { status: "loading" as const, view: null, isLoading: true };
  if (!query.data) return { status: "unlinked" as const, view: null, isLoading: false };
  return { status: "linked" as const, view: query.data, isLoading: false };
}
