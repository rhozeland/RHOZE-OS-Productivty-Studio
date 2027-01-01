import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { needsRoleChoice, onboardingRoute } from "@/lib/account-onboarding";
import { supabase } from "@/integrations/supabase/client";

type ProfileGate = {
  user_type: string | null;
  onboarding_completed_at: string | null;
  created_at: string | null;
};

/** Send a brand-new account to the role screen, and keep the page they were opening. */
export function useAccountGate(userId: string | undefined) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!userId) return;
    if (skipGate(location.pathname)) return;
    let cancelled = false;
    void loadGate(userId).then((row) => {
      if (cancelled || !row) return;
      const target = gateTarget(row, `${location.pathname}${location.search}`);
      if (target) navigate(target, { replace: true });
    });
    return () => { cancelled = true; };
  }, [userId, location.pathname, location.search, navigate]);
}

function skipGate(path: string): boolean {
  return path.startsWith("/welcome") || path.startsWith("/onboarding");
}

async function loadGate(userId: string): Promise<ProfileGate | null> {
  const { data } = await supabase
    .from("profiles")
    .select("user_type, onboarding_completed_at, created_at")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as ProfileGate | null) ?? null;
}

function gateTarget(row: ProfileGate, next: string): string | null {
  const back = next.startsWith("/") ? `?redirect=${encodeURIComponent(next)}` : "";
  if (needsRoleChoice(row.user_type, row.created_at)) return `/welcome${back}`;
  if (row.user_type && !row.onboarding_completed_at) return `${onboardingRoute(row.user_type)}${back}`;
  return null;
}
