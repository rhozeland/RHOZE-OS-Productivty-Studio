/**
 * Settings entry for Brand and Investor accounts: shows verification status
 * and reopens the onboarding steps so the details stay editable afterwards.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { VerificationBadge } from "@/components/onboarding/OnboardingKit";
import { loadAccountDetails, onboardingRoute } from "@/lib/account-onboarding";

const AccountDetailsLink = () => {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["account-details", user?.id],
    enabled: !!user,
    queryFn: () => loadAccountDetails(user!.id),
  });
  if (!data || (data.account_type !== "brand" && data.account_type !== "investor")) return null;
  const brand = data.account_type === "brand";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-background/40 p-4">
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-foreground">{brand ? "Organization details" : "Investor details"}</p>
        <VerificationBadge status={data.verification_status} />
      </div>
      <Link
        to={onboardingRoute(data.account_type)}
        className="inline-flex items-center gap-1.5 text-sm text-foreground underline underline-offset-2 hover:opacity-80"
      >
        {brand ? "Edit organization & verification" : "Edit preferences & verification"}
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  );
};

export default AccountDetailsLink;
