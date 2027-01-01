import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import rhozelandLogo from "@/assets/rhozeland-logo.png";
import { ACCOUNT_TYPES, onboardingRoute, safeReturnPath, type AccountType } from "@/lib/account-onboarding";

const RoleSelectPage = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [saving, setSaving] = useState<AccountType | null>(null);

  const choose = async (role: AccountType) => {
    if (!user || saving) return;
    setSaving(role);
    try {
      const accountType = role === "fan" ? "supporter" : role;
      const { error } = await supabase
        .from("profiles")
        .update({ user_type: role, account_type: accountType } as any)
        .eq("user_id", user.id);
      if (error) throw error;
      // Keep the page they were opening, such as a pitch with the Back sheet.
      const back = safeReturnPath(params.get("redirect"));
      const next = onboardingRoute(role);
      navigate(back ? `${next}?redirect=${encodeURIComponent(back)}` : next, { replace: true });
    } catch (err: any) {
      toast.error(err.message || "Couldn't save your choice. Try again.");
      setSaving(null);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background overflow-hidden px-4 py-10">
      {/* Same ambient gradient as Auth / Onboarding so it feels native. */}
      <div
        className="pointer-events-none fixed inset-0 animated-gradient"
        style={{
          background: `linear-gradient(135deg, hsl(280 65% 72% / 0.2) 0%, hsl(320 65% 62% / 0.15) 25%, hsl(30 75% 62% / 0.14) 50%, hsl(175 55% 52% / 0.12) 75%, hsl(280 65% 72% / 0.2) 100%)`,
          backgroundSize: "300% 300%",
        }}
      />

      <div className="relative z-10 w-full max-w-3xl">
        {/* Logo + headline */}
        <div className="text-center mb-10">
          <img
            src={rhozelandLogo}
            alt="Rhozeland"
            className="w-12 h-12 object-contain mx-auto mb-6"
          />
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-foreground mb-3">
            How do you want to use Rhozeland?
          </h1>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            You can switch anytime — this just personalizes your experience.
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {ACCOUNT_TYPES.map((type, index) => (
            <motion.div
              key={type.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl border border-border/60 bg-card/80 backdrop-blur-xl shadow-xl p-8 flex flex-col"
            >
              <h2 className="font-display text-xl font-bold text-foreground mb-2">{type.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed mb-6">{type.blurb}</p>
              <ul className="space-y-2.5 mb-8 flex-1">
                {type.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2.5 text-sm text-foreground/90">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-foreground/70" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant={index === 0 ? "default" : "outline"}
                onClick={() => choose(type.id)}
                disabled={saving !== null}
                className="rounded-xl h-11 w-full font-semibold"
              >
                {saving === type.id ? "Setting up…" : type.cta}
              </Button>
            </motion.div>
          ))}
        </div>

        {/* Sign-in hint */}
        <p className="text-center text-xs text-muted-foreground mt-8">
          Already have an account?{" "}
          <Link to="/auth" className="underline underline-offset-2 hover:text-foreground transition-colors">
            Sign in
          </Link>
        </p>
        <p className="text-center text-[11px] text-muted-foreground/70 mt-3 max-w-md mx-auto">
          Producers, engineers, visual artists, and promoters — select Creator and pick your role inside.
        </p>
      </div>
    </div>
  );
};

export default RoleSelectPage;
