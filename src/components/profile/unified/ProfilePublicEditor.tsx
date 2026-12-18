import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  ACCOUNT_LABEL,
  ACCOUNT_TYPES,
  SECTION_LABEL,
  SECTIONS_BY_ACCOUNT,
  asExperience,
  asLookingFor,
  asServices,
  readVisibility,
  sanitizePublicPayload,
  sectionDefaultsPublic,
  type AccountType,
  type LookingFor,
  type ProfileSectionId,
  type PublicExperience,
  type PublicProfileLike,
  type PublicService,
} from "@/lib/profile/account";

const sb = supabase as any;

export default function ProfilePublicEditor({
  open,
  onOpenChange,
  profile,
  userId,
  isOwner,
  accountType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: PublicProfileLike;
  userId: string;
  isOwner: boolean;
  accountType: AccountType;
}) {
  const queryClient = useQueryClient();
  const [account, setAccount] = useState<AccountType>(accountType);
  const [introduction, setIntroduction] = useState(profile.introduction || "");
  const [website, setWebsite] = useState(profile.website_url || "");
  const [industry, setIndustry] = useState(profile.industry || "");
  const [mission, setMission] = useState(profile.mission || "");
  const [investorKind, setInvestorKind] = useState(profile.investor_kind || "individual");
  const [interests, setInterests] = useState((profile.interests || []).join(", "));
  const [investmentInterests, setInvestmentInterests] = useState((profile.investment_interests || []).join(", "));
  const [stages, setStages] = useState((profile.preferred_stages || []).join(", "));
  const [availabilityNote, setAvailabilityNote] = useState(profile.availability_note || "");
  const [workPreferences, setWorkPreferences] = useState(profile.work_preferences || "");
  const [looking, setLooking] = useState<LookingFor>(asLookingFor(profile.looking_for));
  const [services, setServices] = useState<PublicService[]>(asServices(profile.services));
  const [experience, setExperience] = useState<PublicExperience[]>(asExperience(profile.experience));
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => {
    const stored = readVisibility(profile.section_visibility);
    const next: Record<string, boolean> = {};
    for (const section of SECTIONS_BY_ACCOUNT[accountType]) {
      next[section] = typeof stored[section] === "boolean"
        ? stored[section]
        : sectionDefaultsPublic(accountType, section);
    }
    return next;
  });
  const [saving, setSaving] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamRole, setTeamRole] = useState("");
  const [teamPublic, setTeamPublic] = useState(false);
  const [partnerName, setPartnerName] = useState("");
  const [partnerSummary, setPartnerSummary] = useState("");
  const [disclosureTitle, setDisclosureTitle] = useState("");
  const [disclosureSummary, setDisclosureSummary] = useState("");
  const [managerUsername, setManagerUsername] = useState("");

  useEffect(() => {
    if (!open) return;
    setAccount(accountType);
  }, [open, accountType]);

  const splitList = (value: string) =>
    value.split(",").map((part) => part.trim()).filter(Boolean).slice(0, 12);

  const save = async () => {
    setSaving(true);
    try {
      const payload: Record<string, unknown> = sanitizePublicPayload({
        introduction: introduction.trim() || null,
        website_url: website.trim() || null,
        industry: industry.trim() || null,
        mission: mission.trim() || null,
        investor_kind: account === "investor" ? investorKind : null,
        interests: splitList(interests),
        investment_interests: splitList(investmentInterests),
        preferred_stages: splitList(stages),
        availability_note: availabilityNote.trim() || null,
        work_preferences: workPreferences.trim() || null,
        looking_for: looking,
        services,
        experience,
        section_visibility: visibility,
      });
      if (isOwner) payload.account_type = account;
      const { error } = await sb.from("profiles").update(payload).eq("user_id", userId);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["profile", userId] });
      toast.success("Public profile updated");
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error?.message || "Could not update the public profile");
    } finally {
      setSaving(false);
    }
  };

  const addTeam = async () => {
    if (!teamName.trim()) return;
    const { error } = await sb.from("profile_team_members").insert({
      profile_user_id: userId,
      display_name: teamName.trim(),
      role_title: teamRole.trim() || null,
      is_public: teamPublic,
    });
    if (error) toast.error(error.message);
    else {
      setTeamName("");
      setTeamRole("");
      toast.success(teamPublic ? "Team member is public" : "Team member saved as private");
      await queryClient.invalidateQueries({ queryKey: ["unified-profile-section", userId] });
    }
  };

  const addPartner = async () => {
    if (!partnerName.trim()) return;
    const { error } = await sb.from("profile_partnerships").insert(sanitizePublicPayload({
      profile_user_id: userId,
      partner_name: partnerName.trim(),
      summary: partnerSummary.trim() || null,
      status: "active",
      is_public: true,
    }));
    if (error) toast.error(error.message);
    else {
      setPartnerName("");
      setPartnerSummary("");
      toast.success("Partnership added");
      await queryClient.invalidateQueries({ queryKey: ["unified-profile-section", userId] });
    }
  };

  const addDisclosure = async (relationship: "investment" | "supported") => {
    if (!disclosureTitle.trim()) return;
    const { error } = await sb.from("profile_public_projects").insert(sanitizePublicPayload({
      profile_user_id: userId,
      title: disclosureTitle.trim(),
      summary: disclosureSummary.trim() || null,
      relationship,
      is_public: true,
    }));
    if (error) toast.error(error.message);
    else {
      setDisclosureTitle("");
      setDisclosureSummary("");
      toast.success("Public project link added");
      await queryClient.invalidateQueries({ queryKey: ["unified-profile-section", userId] });
    }
  };

  const addManager = async () => {
    const username = managerUsername.trim().replace(/^@/, "").toLowerCase();
    if (!username) return;
    const { data, error } = await sb
      .from("profiles")
      .select("user_id, username")
      .eq("username", username)
      .maybeSingle();
    if (error || !data?.user_id) {
      toast.error("No public profile with that username");
      return;
    }
    const { error: insertError } = await sb.from("profile_managers").insert({
      profile_user_id: userId,
      manager_user_id: data.user_id,
    });
    if (insertError) toast.error(insertError.message);
    else {
      setManagerUsername("");
      toast.success(`@${username} can manage this page`);
    }
  };

  const sections = SECTIONS_BY_ACCOUNT[account];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-display">Public profile</SheetTitle>
          <SheetDescription>
            Name, photo, and social links stay in Settings. Wallet, payments, contracts, applicants, and verification documents are not on this page.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-5 pb-8">
          {isOwner && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-foreground">Account type</legend>
              <div className="grid grid-cols-2 gap-2">
                {ACCOUNT_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAccount(type)}
                    className={`rounded-xl border px-3 py-2 text-xs ${account === type ? "border-[#231F20] bg-[#231F20] text-white" : "border-border bg-card"}`}
                  >
                    {ACCOUNT_LABEL[type]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <Field label="Introduction">
            <Textarea value={introduction} onChange={(e) => setIntroduction(e.target.value)} rows={4} />
          </Field>
          <Field label="Website">
            <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
          </Field>
          {account === "creator" && (
            <>
              <Field label="Availability">
                <Input value={availabilityNote} onChange={(e) => setAvailabilityNote(e.target.value)} placeholder="Booking spring sessions" />
              </Field>
              <Field label="Work preferences">
                <Textarea value={workPreferences} onChange={(e) => setWorkPreferences(e.target.value)} rows={2} />
              </Field>
              {(["collaborations", "team", "funding", "partnerships", "opportunities"] as (keyof LookingFor)[]).map((key) => (
                <Field key={key} label={`Looking for · ${key}`}>
                  <Textarea
                    value={looking[key] || ""}
                    onChange={(e) => setLooking({ ...looking, [key]: e.target.value })}
                    rows={2}
                  />
                </Field>
              ))}
              <ServiceEditor services={services} onChange={setServices} />
              <ExperienceEditor experience={experience} onChange={setExperience} />
            </>
          )}
          {account === "supporter" && (
            <Field label="Interests, comma separated">
              <Input value={interests} onChange={(e) => setInterests(e.target.value)} />
            </Field>
          )}
          {account === "brand" && (
            <>
              <Field label="Industry">
                <Input value={industry} onChange={(e) => setIndustry(e.target.value)} />
              </Field>
              <Field label="Mission">
                <Textarea value={mission} onChange={(e) => setMission(e.target.value)} rows={3} />
              </Field>
              <Field label="Public team member">
                <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Name" />
                <Input className="mt-2" value={teamRole} onChange={(e) => setTeamRole(e.target.value)} placeholder="Role" />
                <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={teamPublic} onChange={(e) => setTeamPublic(e.target.checked)} />
                  Show on the public team tab
                </label>
                <Button type="button" variant="outline" size="sm" className="mt-2" onClick={addTeam}>Add</Button>
              </Field>
              <Field label="Public partnership">
                <Input value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="Partner name" />
                <Textarea className="mt-2" value={partnerSummary} onChange={(e) => setPartnerSummary(e.target.value)} rows={2} placeholder="What the partnership is, not the contract" />
                <Button type="button" variant="outline" size="sm" className="mt-2" onClick={addPartner}>Add</Button>
              </Field>
              {isOwner && (
                <Field label="Authorized manager">
                  <Input value={managerUsername} onChange={(e) => setManagerUsername(e.target.value)} placeholder="@username" />
                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={addManager}>Allow</Button>
                </Field>
              )}
            </>
          )}
          {account === "investor" && (
            <>
              <Field label="Designation">
                <div className="flex gap-2">
                  {(["individual", "organization"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setInvestorKind(kind)}
                      className={`rounded-full border px-3 py-1 text-xs ${investorKind === kind ? "border-[#231F20] bg-[#231F20] text-white" : "border-border"}`}
                    >
                      {kind}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Interests, comma separated">
                <Input value={investmentInterests} onChange={(e) => setInvestmentInterests(e.target.value)} />
              </Field>
              <Field label="Stages, comma separated">
                <Input value={stages} onChange={(e) => setStages(e.target.value)} />
              </Field>
            </>
          )}
          {(account === "investor" || account === "brand" || account === "supporter") && (
            <Field label={account === "investor" ? "Disclosed investment" : "Disclosed supported project"}>
              <Input value={disclosureTitle} onChange={(e) => setDisclosureTitle(e.target.value)} placeholder="Project title" />
              <Textarea className="mt-2" value={disclosureSummary} onChange={(e) => setDisclosureSummary(e.target.value)} rows={2} placeholder="Public note. No amounts or terms." />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => addDisclosure(account === "investor" ? "investment" : "supported")}
              >
                Share publicly
              </Button>
            </Field>
          )}

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-foreground">Public sections</legend>
            {sections.map((section) => (
              <label key={section} className="flex items-center justify-between gap-3 text-sm">
                <span>{SECTION_LABEL[section]}</span>
                <input
                  type="checkbox"
                  checked={visibility[section] !== false}
                  onChange={(e) => setVisibility({ ...visibility, [section]: e.target.checked })}
                />
              </label>
            ))}
          </fieldset>

          <Button type="button" className="w-full" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save public profile"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="block space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function ServiceEditor({ services, onChange }: { services: PublicService[]; onChange: (next: PublicService[]) => void }) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [rate, setRate] = useState("");
  return (
    <div className="space-y-2">
      <Label className="text-xs">Service</Label>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
      <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What it includes" />
      <Input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Public rate label, optional" />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          if (!title.trim()) return;
          onChange([...services, { id: crypto.randomUUID(), title: title.trim(), summary: summary.trim(), rate_label: rate.trim() || undefined, available: true }]);
          setTitle("");
          setSummary("");
          setRate("");
        }}
      >
        Add service
      </Button>
      {services.map((service) => (
        <p key={service.id} className="text-xs text-muted-foreground">{service.title}</p>
      ))}
    </div>
  );
}

function ExperienceEditor({ experience, onChange }: { experience: PublicExperience[]; onChange: (next: PublicExperience[]) => void }) {
  const [title, setTitle] = useState("");
  const [org, setOrg] = useState("");
  return (
    <div className="space-y-2">
      <Label className="text-xs">Experience</Label>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Role" />
      <Input value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Organization" />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          if (!title.trim()) return;
          onChange([...experience, { id: crypto.randomUUID(), title: title.trim(), org: org.trim() || undefined }]);
          setTitle("");
          setOrg("");
        }}
      >
        Add experience
      </Button>
    </div>
  );
}

export type { ProfileSectionId };
