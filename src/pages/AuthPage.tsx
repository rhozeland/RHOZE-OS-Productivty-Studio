import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowUpRight, Sparkles, Mail, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { RzApp } from "@/components/rz/RzApp";
import { RzNav } from "@/components/rz/RzNav";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { spring } from "@/lib/motion";
import { useTheme } from "@/contexts/ThemeContext";
import { signedInAuthPath } from "@/lib/account-onboarding";

const REFERRAL_STORAGE_KEY = "pending_referral_code";

// The sign-in tile swaps marks here so AuthPage itself stays the same size.
function AuthMark() {
  const { theme } = useTheme();
  // Dark mode uses the light flat mark. The ink mark disappears on the dark tile.
  const mark = theme === "dark" ? "/rz/rhozeland-mark-mono-light.png" : "/rz/rhozeland-mark-mono.png";
  return <img src={mark} alt="" className="h-11 w-11 object-contain" />;
}

const AuthPage = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const reduceMotion = useReducedMotion();
  // Email path is hidden by default — Google is dominant. User opens it via "Use email instead".
  const [showEmail, setShowEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  // Referral input is HIDDEN by default. We only show it when:
  //   • the URL carries ?ref=CODE (campaign link), or
  //   • the user explicitly clicks "Have a referral code?".
  // This stops random new accounts from farming the SHOPIFY/event codes —
  // you have to know a code exists to redeem one.
  const [showReferral, setShowReferral] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Where to send the user after a successful sign in (e.g. ?redirect=/pitch/cozal-live-run?back=1)
  const redirectTo = signedInAuthPath(searchParams.get("redirect"));

  // Persist any entered referral code so it survives the OAuth redirect
  // and is redeemed by AppLayout once the user is authenticated.
  const stashReferralCode = () => {
    const code = referralCode.trim().toUpperCase();
    if (code) {
      try {
        localStorage.setItem(REFERRAL_STORAGE_KEY, code);
      } catch {}
    }
  };

  // Auto-open the referral field if a campaign link delivered the user here
  // with ?ref=CODE. The field stays hidden for organic signups so codes aren't
  // broadcast.
  const refFromUrl = searchParams.get("ref");
  if (refFromUrl && !referralCode) {
    // setState during render is safe because it's guarded; React bails out
    // once values stabilise.
    setReferralCode(refFromUrl.toUpperCase());
    setShowReferral(true);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSignUp) {
        stashReferralCode();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            // Send fresh signups to the role picker → role-specific
            // onboarding flow (musician or fan).
            emailRedirectTo: `${window.location.origin}/welcome`,
          },
        });
        if (error) throw error;

        if (data.session) {
          toast.success("Account created. You can also continue to rhozeland.com.");
          // Keep the Back link so a new fan returns to the pitch after the role screen.
          navigate(redirectTo, { replace: true });
          return;
        }

        toast.success("Account created. Check your email to confirm your account.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Signed in.");
        // Return to the pitch or other page that sent the person here.
        navigate(redirectTo, { replace: true });
      }
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    stashReferralCode();
    try {
      const { error, redirected } = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
        extraParams: {
          prompt: "select_account",
        },
      });

      if (redirected) return;

      if (error) {
        toast.error(error.message || "Google sign-in failed");
        return;
      }

      toast.success("Signed in with Google.");
    } catch (error: any) {
      toast.error(error.message || "Google sign-in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <RzApp>
    <div className="rz-auth-page relative flex min-h-[100dvh] items-center justify-center overflow-x-clip bg-[#F4F6F7] px-4 pb-8 pt-28 text-[#231F20] sm:px-6 dark:bg-[#231F20] dark:text-[#F4F6F7]">
      {/* Same app bar as Home, with the Rhoze mark. */}
      <RzNav signedIn={false} />

      {/* Centered card */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="rz-auth-content relative z-10 w-full max-w-md"
      >
        {/* Glass card */}
        <div className="rz-auth-card rounded-[28px] p-6 sm:p-9">
          {/* Header */}
          <div className="text-center mb-7">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] border border-border bg-white shadow-sm">
              <AuthMark />
            </div>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.08 }}
              className="font-display text-3xl font-medium tracking-tight text-foreground"
            >
              {isSignUp ? "Create an account" : "Sign in to Rhoze"}
            </motion.h1>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.28, delay: 0.16 }}
              className="mt-1.5 text-sm text-muted-foreground"
            >
              {isSignUp ? "Create an account. Bring your next project to life." : "Real projects. Your next chapter."}
            </motion.p>
          </div>

          {/* Continue to rhozeland.com stays off until that handoff answers. */}

          {/* Referral code — signup only, HIDDEN by default to prevent abuse.
              Users only see this if they came in via ?ref=CODE or click the
              toggle. Don't broadcast that codes exist. */}
          {isSignUp && (
            <div className="mb-4">
              {showReferral ? (
                <div className="space-y-1.5">
                  <Label htmlFor="referral" className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3" /> Referral code
                  </Label>
                  <Input
                    id="referral"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter your code"
                    maxLength={32}
                    autoFocus
                    className="h-11 rounded-xl bg-secondary/30 border-border/50 focus:bg-background transition-colors uppercase tracking-wider"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowReferral(true)}
                  className="text-[11px] text-muted-foreground/70 hover:text-foreground transition-colors"
                >
                  Have a referral code?
                </button>
              )}
            </div>
          )}

          {/* Google sign-in — DOMINANT primary action */}
          <Button
            type="button"
            data-liquid-glass="off"
            variant="ghost"
            className="rz-auth-google w-full h-12 rounded-full px-3 text-sm font-medium [&_svg]:size-[18px] gap-0"
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            <svg aria-hidden="true" className="mr-2.5 h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
            {isSignUp ? "Sign up with Google" : "Sign in with Google"}
          </Button>

          {/* Email path — collapsed by default to keep the form decisive */}
          <AnimatePresence initial={false} mode="wait">
            {!showEmail ? (
              <motion.div
                key="show-email-toggle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mt-6 text-center"
              >
                <button
                  type="button"
                  onClick={() => setShowEmail(true)}
                  data-liquid-glass="off"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-4 text-sm text-foreground transition-colors hover:bg-background"
                >
                  <Mail className="h-3 w-3" /> Or use email instead
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="email-form"
                initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border/60" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-card/80 px-3 text-muted-foreground">or with email</span>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {isSignUp && (
                    <div className="space-y-1.5">
                      <Label htmlFor="name" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</Label>
                      <Input id="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" required className="h-11 rounded-xl bg-secondary/30 border-border/50 focus:bg-background transition-colors" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email</Label>
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hello@email.com" required className="h-11 rounded-xl bg-secondary/30 border-border/50 focus:bg-background transition-colors" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="password" className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Password</Label>
                    <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required minLength={6} className="h-11 rounded-xl bg-secondary/30 border-border/50 focus:bg-background transition-colors" />
                  </div>
                  <Button type="submit" variant="outline" className="w-full h-11 font-medium rounded-xl text-sm" disabled={loading}>
                    {loading ? "Loading..." : isSignUp ? "Create Account" : "Sign In"}
                    <ArrowUpRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowEmail(false)}
                  className="mt-4 w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="h-3 w-3" /> Back to one-click sign in
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-6 text-center">
            <button onClick={() => setIsSignUp(!isSignUp)} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              {isSignUp ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
            </button>
          </div>
          {/* Guests can leave sign-in and keep browsing projects. */}
          <p className="mt-4 text-center">
            <Link className="text-sm font-medium text-[#231F20] underline underline-offset-4" to="/pitch?view=grid">Browse projects as a guest</Link>
          </p>
        </div>

        {/* Footer tagline */}
        {/* Ink at 70% stays readable on the off-white sign-in page. */}
        <p className="mt-6 text-center text-xs text-[#231F20]/70">
          © 2026 Rhozeland · <Link to="/" className="hover:text-foreground transition-colors">Back to home</Link>
        </p>
        <div className="mt-3 flex justify-center text-muted-foreground/70">
          <LegalLinks />
        </div>
      </motion.div>
    </div>
    </RzApp>
  );
};

export default AuthPage;
