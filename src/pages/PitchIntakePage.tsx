/**
 * Start a Pitch. One guided intake for every create button.
 * Publish writes a public project row the Pitch Room already lists.
 * Tokenize later is a quiet note at the end. It does not create a token.
 */
import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import BackerShell from "@/components/backer/BackerShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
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
import { publishPitch, replacePackages, savePitchDraft as saveServerDraft, setInvestorInterestFlag } from "@/lib/pitch-db";

const STEPS = ["The pitch", "What it is", "The goal", "What backers get", "Ways to be backed", "Files", "Review"] as const;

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
  rewardTiers: [],
  sponsorPackages: [],
  investorOpen: false,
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

function keepImage(current: string | null, uploaded: { error?: unknown; url?: string | null }, file: File): string | null {
  if (current) return current;
  if (uploaded.error) return null;
  if (!uploaded.url) return null;
  if (!file.type.startsWith("image/")) return null;
  return uploaded.url;
}

async function firstCover(userId: string, files: File[]): Promise<string | null> {
  let imageUrl: string | null = null;
  for (const file of files) {
    const safe = file.name.replace(/[^a-z0-9.\-_]/gi, "_");
    const path = `${userId}/pitch-${Date.now()}-${safe}`;
    const uploaded = await uploadAndGetUrl("flow-uploads", path, file);
    imageUrl = keepImage(imageUrl, uploaded, file);
  }
  return imageUrl;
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
      const names = files.map((file) => file.name);
      const imageUrl = await firstCover(user.id, files);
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
      const customTiers = draft.rewardTiers
        .filter((tier) => tier.name.trim() && Number(tier.minCad) > 0)
        .map((tier) => ({
          name: tier.name.trim(),
          min_cad: Number(tier.minCad),
          description: tier.description.trim(),
          limit: null,
        }));
      const rewards = customTiers.length > 0
        ? customTiers
        : readPitchOffer(tags, note).rewards.map((reward) => ({
          name: rewardLabel(reward),
          min_cad: 1,
          description: note || rewardLabel(reward),
          limit: null,
        }));
      // A draft row first, then publish. Tokenize later only stores interest.
      const id = await saveServerDraft(user.id, {
        title: draft.title.trim(),
        summary,
        cover: imageUrl || gradientCover(),
        goalCad: goalNumber,
        deadline: draft.deadline,
        rewards,
        tokenizeInterest: draft.tokenizeLater,
        milestones: [],
      }, createdId.current);
      createdId.current = id;
      await publishPitch(id);
      const packages = draft.sponsorPackages
        .filter((item) => item.name.trim() && Number(item.amountCad) > 0)
        .map((item) => ({
          name: item.name.trim(),
          amountCad: Number(item.amountCad),
          deliverables: item.deliverables.split("\n").map((line) => line.trim()).filter(Boolean),
        }));
      // Tables may not be applied yet. The pitch still publishes.
      await replacePackages(id, packages).catch(() => undefined);
      await setInvestorInterestFlag(id, draft.investorOpen).catch(() => undefined);
      toast.success("Pitch published");
      navigate(draft.tokenizeLater ? `/pitch/${id}/studio` : `/pitch/${id}`);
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
        A pitch is a creative project people can back in Canadian dollars. {STEPS[step]}.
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
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Short note</span>
              <Textarea value={draft.note} onChange={(event) => patch({ note: event.target.value })} rows={3} className="rounded-2xl" placeholder="What backers should know" />
            </label>
          </>
        )}

        {step === 4 && (
          <WaysStep draft={draft} patch={patch} />
        )}

        {step === 5 && (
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
          </>
        )}

        {step === 6 && (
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
            {/* Off unless the creator turns it on. Backing stays in Canadian dollars. */}
            <label className="flex items-start gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="mt-1"
                checked={draft.tokenizeLater}
                onChange={(event) => patch({ tokenizeLater: event.target.checked })}
              />
              <span>
                <span className="font-medium text-foreground">Tokenize this project</span>
                <span className="mt-1 block text-xs font-light">Optional. After you publish, this opens a private studio for the project. Fans still back in Canadian dollars.</span>
              </span>
            </label>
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

function WaysStep({ draft, patch }: { draft: PitchDraft; patch: (next: Partial<PitchDraft>) => void }) {
  const addTier = () => patch({ rewardTiers: [...draft.rewardTiers, { name: "", minCad: "", description: "" }] });
  const addPackage = () => patch({ sponsorPackages: [...draft.sponsorPackages, { name: "", amountCad: "", deliverables: "" }] });
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">Optional. Fans, brands, and investors can all be offered. Leave a list empty if you are not ready.</p>
      <section className="space-y-2">
        <h2 className="text-sm font-medium">Fan rewards</h2>
        {draft.rewardTiers.map((tier, index) => (
          <div key={`tier-${index}`} className="grid gap-2 rounded-2xl border p-3">
            <Input value={tier.name} placeholder="Name" onChange={(event) => {
              const rewardTiers = draft.rewardTiers.slice();
              rewardTiers[index] = { ...tier, name: event.target.value };
              patch({ rewardTiers });
            }} />
            <Input inputMode="decimal" value={tier.minCad} placeholder="Minimum CAD" onChange={(event) => {
              const rewardTiers = draft.rewardTiers.slice();
              rewardTiers[index] = { ...tier, minCad: event.target.value };
              patch({ rewardTiers });
            }} />
            <Input value={tier.description} placeholder="What they get" onChange={(event) => {
              const rewardTiers = draft.rewardTiers.slice();
              rewardTiers[index] = { ...tier, description: event.target.value };
              patch({ rewardTiers });
            }} />
          </div>
        ))}
        <Button type="button" variant="outline" className="rounded-full" onClick={addTier}>Add a reward</Button>
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-medium">Brand packages</h2>
        {draft.sponsorPackages.map((item, index) => (
          <div key={`pkg-${index}`} className="grid gap-2 rounded-2xl border p-3">
            <Input value={item.name} placeholder="Package name" onChange={(event) => {
              const sponsorPackages = draft.sponsorPackages.slice();
              sponsorPackages[index] = { ...item, name: event.target.value };
              patch({ sponsorPackages });
            }} />
            <Input inputMode="decimal" value={item.amountCad} placeholder="Amount in CAD" onChange={(event) => {
              const sponsorPackages = draft.sponsorPackages.slice();
              sponsorPackages[index] = { ...item, amountCad: event.target.value };
              patch({ sponsorPackages });
            }} />
            <Textarea value={item.deliverables} rows={3} placeholder="One deliverable per line" onChange={(event) => {
              const sponsorPackages = draft.sponsorPackages.slice();
              sponsorPackages[index] = { ...item, deliverables: event.target.value };
              patch({ sponsorPackages });
            }} />
          </div>
        ))}
        <Button type="button" variant="outline" className="rounded-full" onClick={addPackage}>Add a package</Button>
      </section>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draft.investorOpen} onChange={(event) => patch({ investorOpen: event.target.checked })} />
        Open investor interest
      </label>
    </div>
  );
}

export default PitchIntakePage;
