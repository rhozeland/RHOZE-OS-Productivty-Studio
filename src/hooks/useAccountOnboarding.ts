/**
 * State for the Brand and Investor onboarding wizards: answers, the step
 * reached and verification. Answers are drafted in the browser and saved to
 * the account on every step, so a person can leave and resume anywhere.
 */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  MAX_VERIFICATION_DOCS,
  accountHome,
  documentProblem,
  loadAccountDetails,
  saveAccountDetails,
  submitVerification,
  uploadVerificationDocument,
  type VerificationStatus,
} from "@/lib/account-onboarding";

type Draft<T> = { step?: number; values?: Partial<T>; documents?: string[] };

function readDraft<T>(key: string): Draft<T> {
  try {
    return JSON.parse(window.localStorage.getItem(key) || "{}") as Draft<T>;
  } catch {
    return {};
  }
}

export function useAccountOnboarding<T extends Record<string, unknown>>(options: {
  type: "brand" | "investor";
  defaults: T;
  totalSteps: number;
  /** Answers that belong on the public profile: answer key -> profile column. */
  profileFields: Partial<Record<keyof T, string>>;
}) {
  const { type, defaults, totalSteps, profileFields } = options;
  const { user } = useAuth();
  const navigate = useNavigate();
  const draftKey = `rhozeland.${type}-onboarding.draft`;

  const [values, setValues] = useState<T>(defaults);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [status, setStatus] = useState<VerificationStatus>("not_submitted");
  const [note, setNote] = useState<string | null>(null);
  const [documents, setDocuments] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const columns = [...Object.values(profileFields), "onboarding_completed_at"].join(", ");
        const [row, profileResult] = await Promise.all([
          loadAccountDetails(user.id),
          supabase.from("profiles").select(columns as "*").eq("user_id", user.id).maybeSingle(),
        ]);
        if (cancelled) return;
        const profile = (profileResult.data ?? {}) as Record<string, unknown>;
        const fromProfile: Record<string, unknown> = {};
        for (const [key, column] of Object.entries(profileFields)) {
          if (profile[column as string]) fromProfile[key] = profile[column as string];
        }
        const mine = row && row.account_type === type ? row : null;
        const draft = readDraft<T>(draftKey);
        setValues({ ...defaults, ...fromProfile, ...(mine?.details ?? {}), ...(draft.values ?? {}) } as T);
        setStep(Math.min(totalSteps - 1, Math.max(0, draft.step ?? mine?.onboarding_step ?? 0)));
        setCompleted(Boolean(profile.onboarding_completed_at) && Boolean(mine));
        if (mine) {
          setStatus(mine.verification_status);
          setNote(mine.verification_note);
        }
        const submitted = mine && (mine.verification_status === "pending" || mine.verification_status === "approved");
        setDocuments(submitted ? mine.verification_documents : draft.documents ?? mine?.verification_documents ?? []);
      } catch {
        toast.error("We couldn't load your saved answers. You can still continue.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // Loads once per signed-in person; the options are constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (loading) return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({ step, values, documents } satisfies Draft<T>));
    } catch { /* storage unavailable: the account copy still saves */ }
  }, [draftKey, loading, step, values, documents]);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
  }, []);

  const persist = async (nextStep: number, nextValues: T) => {
    if (!user) throw new Error("Sign in to continue.");
    const profilePatch: Record<string, unknown> = { user_type: type, account_type: type };
    const details: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(nextValues)) {
      const column = profileFields[key as keyof T];
      if (column) profilePatch[column] = typeof value === "string" ? value.trim() || null : value;
      else details[key] = value;
    }
    const { error } = await supabase.from("profiles").update(profilePatch as never).eq("user_id", user.id);
    if (error) throw error;
    await saveAccountDetails({ userId: user.id, type, details, step: nextStep });
  };

  /** Saves the current answers and moves to a step. Returns false when the save failed. */
  const saveAndGo = async (nextStep: number, overrides?: Partial<T>): Promise<boolean> => {
    if (saving) return false;
    const nextValues = { ...values, ...overrides } as T;
    setSaving(true);
    try {
      await persist(nextStep, nextValues);
      setValues(nextValues);
      setStep(nextStep);
      return true;
    } catch (error) {
      toast.error((error as Error)?.message || "We couldn't save that. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const back = () => setStep((current) => Math.max(0, current - 1));

  const addDocument = async (file: File) => {
    if (!user) return;
    const problem = documents.length >= MAX_VERIFICATION_DOCS ? `Upload up to ${MAX_VERIFICATION_DOCS} files.` : documentProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setUploading(true);
    try {
      const path = await uploadVerificationDocument(user.id, file);
      setDocuments((previous) => [...previous, path]);
    } catch (error) {
      toast.error((error as Error)?.message || "We couldn't upload that file.");
    } finally {
      setUploading(false);
    }
  };

  const removeDocument = async (path: string) => {
    setDocuments((previous) => previous.filter((item) => item !== path));
    await supabase.storage.from("account-verification").remove([path]);
  };

  const submitForReview = async (overrides?: Partial<T>): Promise<boolean> => {
    if (!user || saving) return false;
    const nextValues = { ...values, ...overrides } as T;
    setSaving(true);
    try {
      await persist(step, nextValues);
      await submitVerification(user.id, documents);
      setValues(nextValues);
      setStatus("pending");
      setNote(null);
      return true;
    } catch (error) {
      toast.error((error as Error)?.message || "We couldn't send that for review. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const finish = async (destination?: string) => {
    if (!user || saving) return;
    setSaving(true);
    try {
      await persist(totalSteps - 1, values);
      const { error } = await supabase
        .from("profiles")
        .update({ onboarding_completed_at: new Date().toISOString() } as never)
        .eq("user_id", user.id);
      if (error) throw error;
      try { window.localStorage.removeItem(draftKey); } catch { /* nothing to clear */ }
      navigate(destination ?? accountHome(type), { replace: true });
    } catch (error) {
      toast.error((error as Error)?.message || "We couldn't finish setup. Try again.");
      setSaving(false);
    }
  };

  return {
    values, set, step, totalSteps, loading, saving, completed,
    saveAndGo, back, finish,
    verification: { status, note, documents, uploading, addDocument, removeDocument, submitForReview },
  };
}

export type AccountOnboarding<T extends Record<string, unknown>> = ReturnType<typeof useAccountOnboarding<T>>;
