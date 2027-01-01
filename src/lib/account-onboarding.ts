/**
 * Account types and the shared rules for their onboarding: which wizard a type
 * uses, where it lands afterwards, what a step must contain, and how the
 * private details and verification row are read and saved.
 */
import { supabase } from "@/integrations/supabase/client";

export type AccountType = "creator" | "fan" | "brand" | "investor";
export type DetailedAccountType = Exclude<AccountType, "creator">;
export type VerificationStatus = "not_submitted" | "pending" | "approved" | "rejected";

/** Sign-up cards. Investor stays a stored type and is not offered here. */
export const ACCOUNT_TYPES: { id: AccountType; title: string; blurb: string; bullets: string[]; cta: string }[] = [
  {
    id: "creator",
    title: "Creator",
    blurb: "Pitch the work. Get backed by fans and brands.",
    bullets: ["Start a pitch", "Get backed in Canadian dollars", "Tokenize later if you want"],
    cta: "Continue as Creator",
  },
  {
    id: "fan",
    title: "Supporter / Fan",
    blurb: "Find artists you care about. Back the work in Canadian dollars.",
    bullets: ["Discover artists", "Back a pitch", "Follow what happens next"],
    cta: "Continue as Supporter",
  },
  {
    id: "brand",
    title: "Brand / Organization",
    blurb: "Find the right creators. Sponsor work that fits. Keep every partnership in one place.",
    bullets: ["Meet creators and open calls", "Sponsor and partner on projects", "Track applications and spending"],
    cta: "Continue as Brand",
  },
];

const ONBOARDING_ROUTES: Record<AccountType, string> = {
  creator: "/onboarding/musician",
  fan: "/onboarding/fan",
  brand: "/onboarding/brand",
  // Investor onboarding stays in the codebase and is no longer a public door.
  investor: "/welcome",
};

const ACCOUNT_HOMES: Record<AccountType, string> = {
  creator: "/pitch/new",
  fan: "/pitch/cozal-live-run",
  brand: "/pitch/cozal-live-run?for=brands",
  investor: "/backer",
};

/** Accounts created before this instant already use the app without a role. */
export const ROLE_GATE_FROM = "2027-01-01T00:00:00.000Z";

/** Only a brand-new profile with no role is sent to the role screen. */
export function needsRoleChoice(userType: string | null | undefined, createdAt: string | null | undefined): boolean {
  if (userType) return false;
  if (!createdAt) return false;
  return new Date(createdAt).getTime() >= new Date(ROLE_GATE_FROM).getTime();
}

/** Keep a return path on this site. Drop anything that could leave the app. */
export function safeReturnPath(raw: string | null | undefined): string | null {
  if (!isAppPath(raw)) return null;
  return raw;
}

function isAppPath(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  if (!raw.startsWith("/")) return false;
  return !raw.startsWith("//");
}

/** After sign-in, return to the saved page. Home is the fallback. */
export function signedInAuthPath(raw: string | null | undefined): string {
  return safeReturnPath(raw) ?? "/home";
}

/** After a role is saved, keep the page the person was opening. */
export function afterRolePath(role: string, redirect: string | null): string {
  const next = onboardingRoute(role);
  if (!redirect) return next;
  return `${next}?redirect=${encodeURIComponent(redirect)}`;
}

/** Fan setup returns to the Back link when one was saved. */
export function fanExitPath(destination: string | undefined, redirect: string | null): string {
  if (destination) return destination;
  if (redirect) return redirect;
  return accountHome("fan");
}

/** "musician" is the value older accounts may still carry for creators. */
export function toAccountType(value: string | null | undefined): AccountType | null {
  if (value === "musician") return "creator";
  if (value === "creator" || value === "fan" || value === "brand" || value === "investor") return value;
  return null;
}

export function onboardingRoute(userType: string | null | undefined): string {
  return ONBOARDING_ROUTES[toAccountType(userType) ?? "fan"];
}

export function accountHome(userType: string | null | undefined): string {
  return ACCOUNT_HOMES[toAccountType(userType) ?? "fan"];
}

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  not_submitted: "Not verified yet",
  pending: "Pending review",
  approved: "Approved",
  rejected: "Not approved",
};

/** A person can only send verification for review; approval is Rhozeland's. */
export function canSubmitVerification(status: VerificationStatus): boolean {
  return status === "not_submitted" || status === "rejected";
}

/** Restricted investment actions stay locked until a review approves the account. */
export function canUseRestrictedInvesting(status: VerificationStatus): boolean {
  return status === "approved";
}

/** Why an account cannot sign an investment commitment yet, or "" when it can. */
export function investingBlock(row: Pick<AccountDetailsRow, "account_type" | "verification_status"> | null): string {
  if (!row || row.account_type !== "investor") return "";
  if (canUseRestrictedInvesting(row.verification_status)) return "";
  return "Your investor verification needs to be approved before you can sign a commitment. You can still join the interest list.";
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns a full https URL, "" for an empty value, or null when it is not a website. */
export function normalizeWebsite(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".") || /\s/.test(value)) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

export type Problems<T> = Partial<Record<keyof T, string>>;

export type BrandValues = {
  name: string;
  logoUrl: string;
  description: string;
  website: string;
  industry: string;
  location: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

export const BRAND_DEFAULTS: BrandValues = {
  name: "", logoUrl: "", description: "", website: "", industry: "", location: "",
  contactName: "", contactEmail: "", contactPhone: "",
};

export function brandSetupProblems(values: BrandValues): Problems<BrandValues> {
  const out: Problems<BrandValues> = {};
  if (values.name.trim().length < 2) out.name = "Add your organization's name.";
  if (values.description.trim().length < 20) out.description = "Describe what you do in a sentence or two (20+ characters).";
  if (!values.industry) out.industry = "Pick an industry.";
  if (!values.location.trim()) out.location = "Add where you're based.";
  if (normalizeWebsite(values.website) === null) out.website = "Enter a website like yourbrand.com.";
  if (!EMAIL.test(values.contactEmail.trim())) out.contactEmail = "Enter a contact email.";
  return out;
}

export type InvestorValues = {
  kind: "individual" | "organization" | "";
  name: string;
  background: string;
  location: string;
  interests: string[];
  eligibility: string;
  categories: string[];
  stages: string[];
  preferredLocations: string;
  investmentInterests: string[];
};

export const INVESTOR_DEFAULTS: InvestorValues = {
  kind: "", name: "", background: "", location: "", interests: [], eligibility: "",
  categories: [], stages: [], preferredLocations: "", investmentInterests: [],
};

export function investorProfileProblems(values: InvestorValues): Problems<InvestorValues> {
  const out: Problems<InvestorValues> = {};
  if (!values.kind) out.kind = "Choose individual or organization.";
  if (values.name.trim().length < 2) out.name = values.kind === "organization" ? "Add your organization's name." : "Add your name.";
  if (!values.location.trim()) out.location = "Add where you're based.";
  if (values.interests.length === 0) out.interests = "Pick at least one area of interest.";
  return out;
}

export function investorPreferenceProblems(values: InvestorValues): Problems<InvestorValues> {
  const out: Problems<InvestorValues> = {};
  if (values.categories.length === 0) out.categories = "Pick at least one category.";
  if (values.stages.length === 0) out.stages = "Pick at least one project stage.";
  return out;
}

export const CREATIVE_CATEGORIES = ["Music", "Film & video", "Photography", "Visual art", "Fashion", "Design", "Live events", "Writing"];
export const INDUSTRIES = ["Music & audio", "Fashion & apparel", "Food & beverage", "Tech", "Media & entertainment", "Arts & culture", "Non-profit", "Retail", "Agency", "Other"];
export const PROJECT_STAGES = ["Idea", "In production", "Ready to release", "Released & growing"];
export const INVESTMENT_INTERESTS = ["Project funding", "Revenue share", "Sponsorship", "Equity in a venture", "Still exploring"];
export const ELIGIBILITY_OPTIONS = ["Accredited investor", "Friend, family or business associate", "Not sure yet"];

export type AccountDetailsRow = {
  account_type: string;
  details: Record<string, unknown>;
  onboarding_step: number;
  verification_status: VerificationStatus;
  verification_note: string | null;
  verification_documents: string[];
};

export async function loadAccountDetails(userId: string): Promise<AccountDetailsRow | null> {
  const { data, error } = await supabase
    .from("account_details")
    .select("account_type, details, onboarding_step, verification_status, verification_note, verification_documents")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as AccountDetailsRow | null) ?? null;
}

/** Saves answers and the step reached. Never touches the review fields. */
export async function saveAccountDetails(input: {
  userId: string;
  type: DetailedAccountType;
  details: Record<string, unknown>;
  step: number;
}): Promise<void> {
  const { error } = await supabase.from("account_details").upsert(
    { user_id: input.userId, account_type: input.type, details: input.details as never, onboarding_step: input.step },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}

export async function submitVerification(userId: string, documents: string[]): Promise<void> {
  const { error } = await supabase
    .from("account_details")
    .update({ verification_status: "pending", verification_documents: documents })
    .eq("user_id", userId);
  if (error) throw error;
}

const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_VERIFICATION_DOCS = 5;

export function documentProblem(file: { type: string; size: number }): string {
  if (!DOC_TYPES.includes(file.type)) return "Upload a PDF, JPG, PNG or WebP file.";
  if (file.size > 10 * 1024 * 1024) return "Each file must be under 10 MB.";
  return "";
}

export async function uploadVerificationDocument(userId: string, file: File): Promise<string> {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `${userId}/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("account-verification").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

export function documentName(path: string): string {
  return path.split("/").pop()?.replace(/^\d+-/, "") ?? path;
}

export async function uploadProfilePhoto(userId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please pick an image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${userId}/onboarding-avatar.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  return `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
}
