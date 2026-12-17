/**
 * InvestorOnboardingPage — Investor steps after account type selection.
 * Steps: Investor profile → Verification → Investment preferences → Dashboard.
 * No funds, payment details or wallets are asked for here.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { ArrowRight, Bookmark, Compass, LineChart, Loader2, Lock, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAccountOnboarding } from "@/hooks/useAccountOnboarding";
import {
  ChipGroup, DashboardTiles, FieldError, OnboardingShell, StepCard, VerificationBadge, VerificationPanel,
  type DashboardTile,
} from "@/components/onboarding/OnboardingKit";
import {
  CREATIVE_CATEGORIES, ELIGIBILITY_OPTIONS, INVESTMENT_INTERESTS, INVESTOR_DEFAULTS, PROJECT_STAGES,
  accountHome, canUseRestrictedInvesting, investorPreferenceProblems, investorProfileProblems,
  type InvestorValues, type Problems,
} from "@/lib/account-onboarding";

const TOTAL = 4;
const PROFILE_FIELDS = { name: "display_name", location: "location" } as const;
const KINDS = ["Individual", "Organization"];

const TILES: DashboardTile[] = [
  { icon: Compass, title: "Opportunities", body: "Projects open to backing right now.", to: "/backer" },
  { icon: Bookmark, title: "Saved projects", body: "Pitches you follow and want to revisit.", to: "/pitch" },
  { icon: Receipt, title: "Funding activity", body: "Your pledges and where each one stands.", to: "/pitch/pledges" },
  { icon: LineChart, title: "Portfolio", body: "Everything you hold, in one view.", to: "/portfolio" },
];

const InvestorOnboardingPage = () => {
  const navigate = useNavigate();
  const flow = useAccountOnboarding<InvestorValues>({ type: "investor", defaults: INVESTOR_DEFAULTS, totalSteps: TOTAL, profileFields: PROFILE_FIELDS });
  const { values, set, step, saving, verification } = flow;
  const [problems, setProblems] = useState<Problems<InvestorValues>>({});
  const organization = values.kind === "organization";

  const next = async (target: number, check: (input: InvestorValues) => Problems<InvestorValues>) => {
    const found = check(values);
    setProblems(found);
    if (Object.keys(found).length === 0) await flow.saveAndGo(target);
  };

  if (flow.loading) {
    return (
      <OnboardingShell step={0} totalSteps={TOTAL}>
        <div className="flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" aria-label="Loading" /></div>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL}
      onBack={flow.back}
      onClose={flow.completed ? () => navigate(accountHome("investor"), { replace: true }) : undefined}
    >
      <AnimatePresence mode="wait">
        {step === 0 && (
          <StepCard id="investor-profile" step={0} totalSteps={TOTAL} eyebrow="Investor profile" title="Tell us about you">
            <form noValidate className="space-y-5" onSubmit={(event) => { event.preventDefault(); void next(1, investorProfileProblems); }}>
              <ChipGroup
                label="Account for"
                options={KINDS}
                single
                selected={values.kind ? [values.kind === "organization" ? "Organization" : "Individual"] : []}
                onChange={(picked) => set("kind", picked[0] ? (picked[0].toLowerCase() as InvestorValues["kind"]) : "")}
                error={problems.kind}
              />
              <div className="space-y-1.5">
                <Label htmlFor="investor-name">{organization ? "Organization name" : "Name"}</Label>
                <Input id="investor-name" value={values.name} onChange={(e) => set("name", e.target.value)} maxLength={80} className="rounded-xl h-11" aria-invalid={!!problems.name} />
                <FieldError message={problems.name} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="investor-location">Location</Label>
                <Input id="investor-location" value={values.location} onChange={(e) => set("location", e.target.value)} maxLength={80} placeholder="Toronto, ON" className="rounded-xl h-11" aria-invalid={!!problems.location} />
                <FieldError message={problems.location} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="investor-background">Background <span className="text-muted-foreground font-normal">(optional, private)</span></Label>
                <Textarea id="investor-background" value={values.background} onChange={(e) => set("background", e.target.value)} maxLength={400} rows={3} placeholder="A line or two on your experience." className="rounded-xl" />
              </div>
              <ChipGroup label="Areas of interest" options={CREATIVE_CATEGORIES} selected={values.interests} onChange={(picked) => set("interests", picked)} error={problems.interests} />
              <Button type="submit" disabled={saving} className="rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Save and continue <ArrowRight className="w-4 h-4" /></>}
              </Button>
            </form>
          </StepCard>
        )}

        {step === 1 && (
          <StepCard
            id="investor-verification"
            step={1}
            totalSteps={TOTAL}
            eyebrow="Verification"
            title={organization ? "Verify your organization" : "Verify your identity"}
            subtitle="Some investment actions need a verified, eligible account. You can browse while this is pending, or do it later."
          >
            <VerificationPanel
              status={verification.status}
              note={verification.note}
              documents={verification.documents}
              uploading={verification.uploading}
              saving={saving}
              hint={organization ? "Upload registration or incorporation documents." : "Upload a government-issued photo ID."}
              onAdd={verification.addDocument}
              onRemove={verification.removeDocument}
              onSubmit={async () => { if (await verification.submitForReview()) toast.success("Sent for review."); }}
              onContinue={() => void flow.saveAndGo(2)}
            >
              <ChipGroup
                label="Eligibility (optional)"
                options={ELIGIBILITY_OPTIONS}
                single
                selected={values.eligibility ? [values.eligibility] : []}
                onChange={(picked) => set("eligibility", picked[0] ?? "")}
              />
            </VerificationPanel>
          </StepCard>
        )}

        {step === 2 && (
          <StepCard
            id="investor-preferences"
            step={2}
            totalSteps={TOTAL}
            eyebrow="Investment preferences"
            title="What are you looking for?"
            subtitle="We use this to show you relevant projects. No funds or payment details are needed."
          >
            <form noValidate className="space-y-5" onSubmit={(event) => { event.preventDefault(); void next(3, investorPreferenceProblems); }}>
              <ChipGroup label="Creative categories" options={CREATIVE_CATEGORIES} selected={values.categories} onChange={(picked) => set("categories", picked)} error={problems.categories} />
              <ChipGroup label="Project stages" options={PROJECT_STAGES} selected={values.stages} onChange={(picked) => set("stages", picked)} error={problems.stages} />
              <ChipGroup label="Investment interests (optional)" options={INVESTMENT_INTERESTS} selected={values.investmentInterests} onChange={(picked) => set("investmentInterests", picked)} />
              <div className="space-y-1.5">
                <Label htmlFor="investor-locations">Preferred locations <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input id="investor-locations" value={values.preferredLocations} onChange={(e) => set("preferredLocations", e.target.value)} maxLength={120} placeholder="Toronto, GTA, anywhere in Canada…" className="rounded-xl h-11" />
              </div>
              <Button type="submit" disabled={saving} className="rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Save and continue <ArrowRight className="w-4 h-4" /></>}
              </Button>
            </form>
          </StepCard>
        )}

        {step === 3 && (
          <StepCard
            id="investor-dashboard"
            step={3}
            totalSteps={TOTAL}
            eyebrow="Investor dashboard"
            title="Your dashboard is ready"
            subtitle="Browse opportunities, save projects and follow your funding. Pick a place to begin."
          >
            <div className="mb-4 flex flex-col items-center gap-2">
              <VerificationBadge status={verification.status} />
              {!canUseRestrictedInvesting(verification.status) && (
                <p className="inline-flex items-start gap-1.5 text-xs text-muted-foreground text-center max-w-sm">
                  <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  Restricted investment actions stay locked until your verification is approved. You can browse and save projects now.
                </p>
              )}
            </div>
            <DashboardTiles tiles={TILES} disabled={saving} onOpen={(to) => void flow.finish(to)} />
            <Button onClick={() => void flow.finish()} disabled={saving} className="mt-5 rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Go to my dashboard <ArrowRight className="w-4 h-4" /></>}
            </Button>
          </StepCard>
        )}
      </AnimatePresence>
    </OnboardingShell>
  );
};

export default InvestorOnboardingPage;
