/**
 * BrandOnboardingPage — Brand / Organization steps after account type selection.
 * Steps: Organization setup → Verification → Public profile preview → Dashboard.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { ArrowRight, Briefcase, Globe, Handshake, Loader2, MapPin, MessageSquare, Receipt, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountOnboarding } from "@/hooks/useAccountOnboarding";
import {
  DashboardTiles, FieldError, OnboardingShell, PhotoPicker, StepCard, VerificationBadge, VerificationPanel,
  type DashboardTile,
} from "@/components/onboarding/OnboardingKit";
import {
  BRAND_DEFAULTS, INDUSTRIES, accountHome, brandSetupProblems, normalizeWebsite, uploadProfilePhoto,
  type BrandValues, type Problems,
} from "@/lib/account-onboarding";

const TOTAL = 4;

const PROFILE_FIELDS = {
  name: "display_name",
  logoUrl: "avatar_url",
  description: "bio",
  website: "portfolio_url",
  location: "location",
} as const;

const TILES: DashboardTile[] = [
  { icon: Users, title: "Creators", body: "Browse creators and the work they're pitching.", to: "/pitch" },
  { icon: Briefcase, title: "Opportunities & applications", body: "Open calls and the pitches creators send you.", to: "/pitch?side=brands" },
  { icon: Handshake, title: "Sponsorships & partnerships", body: "Projects you can sponsor or partner on.", to: "/backer" },
  { icon: Receipt, title: "Investments & spending", body: "Everything you've pledged, in one list.", to: "/pitch/pledges" },
  { icon: MessageSquare, title: "Messages", body: "Talk with creators directly.", to: "/messages" },
];

const PROFILE_SECTIONS = ["Campaigns", "Opportunities", "Supported projects", "Collaborations"];

const BrandOnboardingPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const flow = useAccountOnboarding<BrandValues>({ type: "brand", defaults: BRAND_DEFAULTS, totalSteps: TOTAL, profileFields: PROFILE_FIELDS });
  const { values, set, step, saving, verification } = flow;
  const [problems, setProblems] = useState<Problems<BrandValues>>({});
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const saveSetup = async () => {
    const found = brandSetupProblems(values);
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    await flow.saveAndGo(1, { website: normalizeWebsite(values.website) ?? "" });
  };

  const uploadLogo = async (file: File) => {
    if (!user) return;
    setUploadingLogo(true);
    try {
      set("logoUrl", await uploadProfilePhoto(user.id, file));
    } catch (error) {
      toast.error((error as Error)?.message || "Could not upload the logo.");
    } finally {
      setUploadingLogo(false);
    }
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
      onClose={flow.completed ? () => navigate(accountHome("brand"), { replace: true }) : undefined}
    >
      <AnimatePresence mode="wait">
        {step === 0 && (
          <StepCard id="brand-setup" step={0} totalSteps={TOTAL} eyebrow="Organization setup" title="Tell creators who you are">
            <form
              noValidate
              className="space-y-5"
              onSubmit={(event) => { event.preventDefault(); void saveSetup(); }}
            >
              <PhotoPicker label="Logo" url={values.logoUrl} uploading={uploadingLogo} onFile={uploadLogo} onRemove={() => set("logoUrl", "")} square />

              <div className="space-y-1.5">
                <Label htmlFor="brand-name">Business / organization name</Label>
                <Input id="brand-name" value={values.name} onChange={(e) => set("name", e.target.value)} maxLength={80} className="rounded-xl h-11" aria-invalid={!!problems.name} />
                <FieldError message={problems.name} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="brand-description">Description</Label>
                <Textarea id="brand-description" value={values.description} onChange={(e) => set("description", e.target.value)} maxLength={400} rows={3} placeholder="What you do and who you work with." className="rounded-xl" aria-invalid={!!problems.description} />
                <FieldError message={problems.description} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="brand-industry">Industry</Label>
                  <Select value={values.industry} onValueChange={(value) => set("industry", value)}>
                    <SelectTrigger id="brand-industry" className="rounded-xl h-11" aria-invalid={!!problems.industry}><SelectValue placeholder="Choose one" /></SelectTrigger>
                    <SelectContent className="z-[60]">
                      {INDUSTRIES.map((industry) => <SelectItem key={industry} value={industry}>{industry}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FieldError message={problems.industry} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="brand-location">Location</Label>
                  <Input id="brand-location" value={values.location} onChange={(e) => set("location", e.target.value)} maxLength={80} placeholder="Toronto, ON" className="rounded-xl h-11" aria-invalid={!!problems.location} />
                  <FieldError message={problems.location} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="brand-website">Website <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <Input id="brand-website" value={values.website} onChange={(e) => set("website", e.target.value)} maxLength={200} placeholder="yourbrand.com" inputMode="url" className="rounded-xl h-11" aria-invalid={!!problems.website} />
                <FieldError message={problems.website} />
              </div>

              <div className="space-y-3 rounded-2xl border border-border/60 bg-background/40 p-4">
                <p className="text-sm font-medium text-foreground">Contact details <span className="text-muted-foreground font-normal">· private, never shown on your profile</span></p>
                <div className="space-y-1.5">
                  <Label htmlFor="brand-contact-email">Contact email</Label>
                  <Input id="brand-contact-email" type="email" value={values.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} maxLength={254} className="rounded-xl h-11" aria-invalid={!!problems.contactEmail} />
                  <FieldError message={problems.contactEmail} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="brand-contact-name">Contact name <span className="text-muted-foreground font-normal">(optional)</span></Label>
                    <Input id="brand-contact-name" value={values.contactName} onChange={(e) => set("contactName", e.target.value)} maxLength={80} className="rounded-xl h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="brand-contact-phone">Phone <span className="text-muted-foreground font-normal">(optional)</span></Label>
                    <Input id="brand-contact-phone" type="tel" value={values.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} maxLength={30} className="rounded-xl h-11" />
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={saving || uploadingLogo} className="rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Save and continue <ArrowRight className="w-4 h-4" /></>}
              </Button>
            </form>
          </StepCard>
        )}

        {step === 1 && (
          <StepCard
            id="brand-verification"
            step={1}
            totalSteps={TOTAL}
            eyebrow="Brand verification"
            title="Verify your organization"
            subtitle="Verified brands earn creators' trust faster. You can do this now or come back to it later."
          >
            <VerificationPanel
              status={verification.status}
              note={verification.note}
              documents={verification.documents}
              uploading={verification.uploading}
              saving={saving}
              hint="Upload a business registration, incorporation document or similar proof."
              onAdd={verification.addDocument}
              onRemove={verification.removeDocument}
              onSubmit={async () => { if (await verification.submitForReview()) toast.success("Sent for review."); }}
              onContinue={() => void flow.saveAndGo(2)}
            />
          </StepCard>
        )}

        {step === 2 && (
          <StepCard
            id="brand-profile"
            step={2}
            totalSteps={TOTAL}
            eyebrow="Public brand profile"
            title="Here's how creators will see you"
            subtitle="This is your public profile. Contact details stay private."
          >
            <div className="rounded-2xl border border-border bg-background/60 p-5">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-muted flex items-center justify-center text-lg font-medium text-muted-foreground">
                  {values.logoUrl ? <img src={values.logoUrl} alt={`${values.name} logo`} className="h-full w-full object-cover" /> : values.name.trim().charAt(0).toUpperCase() || "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-medium text-foreground truncate">{values.name || "Your organization"}</p>
                  <p className="text-xs text-muted-foreground">{[values.industry, values.location].filter(Boolean).join(" · ")}</p>
                  <div className="mt-2"><VerificationBadge status={verification.status} /></div>
                </div>
              </div>
              {values.description && <p className="mt-4 text-sm text-foreground/90 leading-relaxed">{values.description}</p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {values.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{values.location}</span>}
                {values.website && <span className="inline-flex items-center gap-1"><Globe className="w-3.5 h-3.5" />{values.website.replace(/^https?:\/\//, "")}</span>}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2">
                {PROFILE_SECTIONS.map((section) => (
                  <div key={section} className="rounded-xl border border-border/60 px-3 py-2">
                    <dt className="text-xs font-medium text-foreground">{section}</dt>
                    <dd className="text-[11px] text-muted-foreground">None yet</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">Campaigns, opportunities and collaborations appear here as you start them. Nothing is required today.</p>
            <Button onClick={() => void flow.saveAndGo(3)} disabled={saving} className="mt-5 rounded-xl h-12 w-full font-semibold gap-1.5 text-base">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Looks good <ArrowRight className="w-4 h-4" /></>}
            </Button>
            <button type="button" onClick={() => void flow.saveAndGo(0)} className="block mx-auto text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors pt-3">
              Edit details
            </button>
          </StepCard>
        )}

        {step === 3 && (
          <StepCard
            id="brand-dashboard"
            step={3}
            totalSteps={TOTAL}
            eyebrow="Brand dashboard"
            title="Your dashboard is ready"
            subtitle="Everything a brand needs, without having to start a campaign today. Pick a place to begin."
          >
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

export default BrandOnboardingPage;
