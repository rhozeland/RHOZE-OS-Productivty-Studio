/**
 * Start a Pitch. One guided intake for every create button.
 * Publish writes a public project row the Pitch Room already lists.
 * Tokenize later only notes interest and shows the DevNet Pre-Audit badge.
 */
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import BackerShell from "@/components/backer/BackerShell";
import { DevNetBadge } from "@/components/pitch/PitchFacts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { uploadAndGetUrl } from "@/lib/storage-utils";
import {
  PITCH_CATEGORIES,
  PITCH_REWARDS,
  encodePitchTags,
  formatDeadline,
  readPitchOffer,
  rewardLabel,
  savePitchDraft,
  takePitchDraft,
  takePitchPrefill,
  type PitchDraft,
} from "@/lib/pitch-intake";

const STEPS = ["The pitch", "What it is", "The goal", "What backers get", "Files", "Review"] as const;

const emptyDraft = (): PitchDraft => ({
  title: "",
  summary: "",
  category: "",
  goal: "",
  deadline: "",
  rewards: [],
  revenueSharePct: "",
  note: "",
  tokenizeLater: false,
});

function todayIso() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function gradientCover() {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 800'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#F24CAE'/><stop offset='1' stop-color='#231F20'/></linearGradient></defs><rect width='600' height='800' fill='url(#g)'/></svg>",
  )}`;
}

const PitchIntakePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const createdId = useRef<string | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<PitchDraft>(() => {
    const saved = takePitchDraft();
    const prefill = takePitchPrefill();
    const base = saved ?? emptyDraft();
    if (!saved && prefill) {
      base.title = prefill.title;
      base.summary = prefill.summary;
    }
    return base;
  });
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");

  const goalNumber = Number(draft.goal.replace(/,/g, ""));
  const shareNumber = Number(draft.revenueSharePct);
  const offer = useMemo(
    () => readPitchOffer(
      encodePitchTags({
        category: draft.category || "other",
        deadline: draft.deadline,
        rewards: draft.rewards,
        revenueSharePct: Number.isFinite(shareNumber) ? shareNumber : null,
        tokenizeLater: draft.tokenizeLater,
        fileNames: files.map((file) => file.name),
      }),
      draft.note,
    ),
    [draft, files, shareNumber],
  );

  const patch = (next: Partial<PitchDraft>) => setDraft((current) => ({ ...current, ...next }));

  const toggleReward = (key: string) => {
    patch({
      rewards: draft.rewards.includes(key)
        ? draft.rewards.filter((item) => item !== key)
        : [...draft.rewards, key],
    });
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const accepted: File[] = [];
    for (const file of Array.from(list)) {
      if (file.size > 8 * 1024 * 1024) {
        toast.error(`${file.name} must be under 8MB`);
        continue;
      }
      accepted.push(file);
    }
    if (accepted.length === 0) return;
    setFiles((current) => [...current, ...accepted]);
    setPreviews((current) => [...current, ...accepted.map((file) => (file.type.startsWith("image/") ? URL.createObjectURL(file) : ""))]);
  };

  const removeFile = (index: number) => {
    const preview = previews[index];
    if (preview) URL.revokeObjectURL(preview);
    setFiles((current) => current.filter((_, item) => item !== index));
    setPreviews((current) => current.filter((_, item) => item !== index));
  };

  const stepError = (): string => {
    if (step === 0) {
      if (!draft.title.trim()) return "Add a title.";
      if (!draft.summary.trim()) return "Add a one-line summary.";
      if (draft.summary.trim().length > 140) return "Keep the summary to one line, 140 characters or fewer.";
    }
    if (step === 1 && !draft.category) return "Choose what it is.";
    if (step === 2) {
      if (!Number.isFinite(goalNumber) || goalNumber <= 0) return "Enter a funding goal in CAD.";
      if (!draft.deadline) return "Pick a deadline.";
      if (draft.deadline < todayIso()) return "Pick a deadline that is today or later.";
    }
    if (step === 3 && draft.rewards.includes("revenue_share")) {
      if (!Number.isFinite(shareNumber) || shareNumber <= 0 || shareNumber > 100) {
        return "Enter a revenue share between 1 and 100.";
      }
    }
    return "";
  };

  const next = () => {
    const problem = stepError();
    setError(problem);
    if (!problem) setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const publish = async () => {
    const problem = stepError();
    if (problem) {
      setError(problem);
      return;
    }
    if (!user) {
      savePitchDraft(draft);
      navigate(`/auth?redirect=${encodeURIComponent("/pitch/new")}`);
      return;
    }
    setPublishing(true);
    setError("");
    try {
      let imageUrl: string | null = null;
      const names = files.map((file) => file.name);
      for (const file of files) {
        const safe = file.name.replace(/[^a-z0-9.\-_]/gi, "_");
        const path = `${user.id}/pitch-${Date.now()}-${safe}`;
        const uploaded = await uploadAndGetUrl("flow-uploads", path, file);
        // A failed upload still keeps the file name on the pitch.
        if (!uploaded.error && uploaded.url && !imageUrl && file.type.startsWith("image/")) {
          imageUrl = uploaded.url;
        }
      }
      const summary = draft.summary.trim();
      const note = draft.note.trim();
      const tags = encodePitchTags({
        category: draft.category,
        deadline: draft.deadline,
        rewards: draft.rewards,
        revenueSharePct: draft.rewards.includes("revenue_share") ? shareNumber : null,
        tokenizeLater: draft.tokenizeLater,
        fileNames: names,
      });
      let id = createdId.current;
      if (!id) {
        const { data, error: createError } = await (supabase.rpc as any)("create_project_with_owner", {
          _title: draft.title.trim(),
          _description: summary,
          _vision: summary,
          _scope_of_work: note || null,
          _project_type: draft.category,
          _status: "active",
          _cover_color: "#F24CAE",
          _cover_image_url: imageUrl || gradientCover(),
        });
        if (createError) throw createError;
        const project = Array.isArray(data) ? data[0] : data;
        id = project?.id as string | undefined;
        if (!id) throw new Error("The pitch did not save.");
        createdId.current = id;
      }
      const { error: updateError } = await supabase.from("projects").update({
        title: draft.title.trim(),
        description: summary,
        vision: summary,
        scope_of_work: note || null,
        project_type: draft.category,
        is_public: true,
        pitch_ask_cad: goalNumber,
        total_budget: goalNumber,
        currency: "CAD",
        categories: tags,
        pitch_media_url: imageUrl,
        cover_image_url: imageUrl || gradientCover(),
        // Interest only. This does not create or attach a token.
        tokenize_ready: draft.tokenizeLater,
        backer_tokenized: false,
      }).eq("id", id);
      if (updateError) throw updateError;
      toast.success("Pitch published");
      navigate(`/pitch/${id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "The pitch did not publish.";
      setError(message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <BackerShell>
      <p className="rz-desk-meta">Start a Pitch · Step {step + 1} of {STEPS.length}</p>
      <h1 className="mt-2 font-display text-4xl">Start a Pitch</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        A pitch is a creative project people can back in the Pitch Room. {STEPS[step]}.
      </p>
      <div className="mt-4 flex gap-1" aria-hidden>
        {STEPS.map((label, index) => (
          <span key={label} className={`h-1 flex-1 rounded-full ${index <= step ? "bg-foreground" : "bg-muted"}`} />
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {step === 0 && (
          <>
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Title</span>
              <Input value={draft.title} onChange={(event) => patch({ title: event.target.value })} className="h-12 rounded-2xl" placeholder="Name the work" />
            </label>
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">One-line summary</span>
              <Input value={draft.summary} onChange={(event) => patch({ summary: event.target.value })} className="h-12 rounded-2xl" placeholder="What is this, in one sentence?" maxLength={140} />
            </label>
          </>
        )}

        {step === 1 && (
          <div className="grid grid-cols-2 gap-2">
            {PITCH_CATEGORIES.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={draft.category === item.key}
                onClick={() => patch({ category: item.key })}
                className={`min-h-12 rounded-2xl border px-3 text-sm font-medium ${draft.category === item.key ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <>
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Funding goal in CAD</span>
              <Input inputMode="decimal" value={draft.goal} onChange={(event) => patch({ goal: event.target.value })} className="h-12 rounded-2xl tabular-nums" placeholder="5000" />
            </label>
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Deadline</span>
              <Input type="date" min={todayIso()} value={draft.deadline} onChange={(event) => patch({ deadline: event.target.value })} className="h-12 rounded-2xl" />
            </label>
          </>
        )}

        {step === 3 && (
          <>
            <p className="text-sm text-muted-foreground">Choose any. You can leave this empty and add a note.</p>
            <div className="grid gap-2">
              {PITCH_REWARDS.map((item) => {
                const on = draft.rewards.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleReward(item.key)}
                    className={`min-h-12 rounded-2xl border px-4 text-left text-sm font-medium ${on ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            {draft.rewards.includes("revenue_share") && (
              <label className="block space-y-2">
                <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Revenue share %</span>
                <Input inputMode="decimal" value={draft.revenueSharePct} onChange={(event) => patch({ revenueSharePct: event.target.value })} className="h-12 rounded-2xl tabular-nums" placeholder="10" />
              </label>
            )}
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Short note</span>
              <Textarea value={draft.note} onChange={(event) => patch({ note: event.target.value })} rows={3} className="rounded-2xl" placeholder="What backers should know" />
            </label>
          </>
        )}

        {step === 4 && (
          <>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <span className="text-sm font-medium">Add files and media</span>
              <span className="text-xs text-muted-foreground">Images, audio, video, or documents. 8MB each.</span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(event) => {
                  addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            {files.length > 0 && (
              <ul className="space-y-2">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className="flex items-center gap-3 rounded-2xl border border-border px-3 py-2">
                    {previews[index] ? <img src={previews[index]} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-lg bg-muted text-[10px]">File</span>}
                    <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                    <button type="button" className="text-xs text-muted-foreground" onClick={() => removeFile(index)}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
            {!user && <p className="text-xs text-muted-foreground">Sign in before you publish. Files stay on this page until you leave.</p>}
            <div className="flex items-start justify-between gap-4 rounded-2xl border border-border px-4 py-4">
              <div>
                <p className="text-sm font-medium">Tokenize later</p>
                <p className="mt-1 text-xs text-muted-foreground">This only notes interest. RhozeOS does not create a token.</p>
              </div>
              <Switch checked={draft.tokenizeLater} onCheckedChange={(value) => patch({ tokenizeLater: value })} aria-label="Tokenize later" />
            </div>
            {draft.tokenizeLater && (
              <div className="space-y-2">
                <DevNetBadge />
                <p className="text-xs text-muted-foreground">Solana on this prototype is DevNet and has not been audited.</p>
              </div>
            )}
          </>
        )}

        {step === 5 && (
          <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
            <h2 className="font-display text-2xl">{draft.title}</h2>
            <p className="text-sm text-muted-foreground">{draft.summary}</p>
            <p className="text-sm">Goal {Number.isFinite(goalNumber) ? goalNumber.toLocaleString("en-CA", { style: "currency", currency: "CAD" }) : draft.goal}</p>
            {formatDeadline(draft.deadline) && <p className="text-sm">Deadline {formatDeadline(draft.deadline)}</p>}
            <div className="flex flex-wrap gap-1.5">
              {offer.categoryLabel && <span className="rounded-full bg-muted px-3 py-1 text-xs">{offer.categoryLabel}</span>}
              {offer.rewards.map((reward) => <span key={reward.key} className="rounded-full bg-muted px-3 py-1 text-xs">{rewardLabel(reward)}</span>)}
            </div>
            {draft.note && <p className="text-sm text-muted-foreground">{draft.note}</p>}
            {files.length > 0 && <p className="text-xs text-muted-foreground">Files: {files.map((file) => file.name).join(", ")}</p>}
            {draft.tokenizeLater && <DevNetBadge />}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" className="rounded-full" onClick={() => { setError(""); setStep((current) => current - 1); }}>
              Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button type="button" className="flex-1 rounded-full" onClick={next}>Next</Button>
          ) : (
            <Button type="button" className="flex-1 rounded-full" disabled={publishing} onClick={() => { void publish(); }}>
              {publishing ? "Publishing..." : "Publish pitch"}
            </Button>
          )}
        </div>
      </div>
    </BackerShell>
  );
};

export default PitchIntakePage;
