/**
 * Start a Pitch. One door at a time, saved in this browser until publish.
 * A pitch needs a cover, a story, a goal, a deadline, and one proof link.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { DealRoom } from "@/components/pitch/DealRoom";
import { missingToPublish, type DealContent, type SourcedNumber } from "@/lib/deal-room";
import { publishPitch, savePitchDraft } from "@/lib/pitch-db";
import { supabase } from "@/integrations/supabase/client";
import type { PitchRow } from "@/lib/pitch-db";
import { INCOME_TYPES, type IncomeStream } from "@/lib/income";

function markVerified(error: unknown, data: { verified?: boolean } | null): boolean {
  if (error) return false;
  return data?.verified === true;
}

function checkReason(error: unknown, data: { reason?: string } | null): string {
  if (error) return "The check could not run. A number you type stays self-reported.";
  return data?.reason || "";
}

function checkedSocial(social: Social, error: unknown, data: { verified?: boolean; checked?: string; followers?: unknown; reason?: string } | null): Social {
  const followers = data?.followers ? String(data.followers) : social.followers;
  return { ...social, verified: markVerified(error, data), checked: data?.checked || "", followers, reason: checkReason(error, data) };
}

const KEY = "rhozeos.pitch-guide.v1";
const SOCIALS = ["instagram", "tiktok", "youtube", "x", "spotify", "website"] as const;

type Social = {
  platform: string;
  url: string;
  code: string;
  verified: boolean;
  selfReported: string;
  followers: string;
  checked: string;
  reason: string;
};

type Guide = {
  title: string;
  tagline: string;
  story: string;
  goal: string;
  deadline: string;
  cover: string;
  socials: Social[];
  pastWork: { title: string; url: string }[];
  rewards: { name: string; min_cad: string; description: string }[];
  income: IncomeStream[];
  funds: { label: string; percent: number }[];
  milestones: { phase: string; title: string; targetDate: string; amountCad: string; percent: string }[];
};

const blank = (): Guide => ({
  title: "",
  tagline: "",
  story: "",
  goal: "",
  deadline: "",
  cover: "",
  socials: SOCIALS.map((platform) => ({ platform, url: "", code: `RHOZE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, verified: false, selfReported: "", followers: "", checked: "", reason: "" })),
  pastWork: [{ title: "", url: "" }],
  rewards: [{ name: "", min_cad: "", description: "" }],
  income: [],
  funds: [],
  milestones: [],
});

function loadGuide(): Guide {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const parsed = JSON.parse(raw) as Partial<Guide>;
    return {
      ...blank(),
      ...parsed,
      income: Array.isArray(parsed.income) ? parsed.income : [],
      funds: Array.isArray(parsed.funds) ? parsed.funds : [],
      milestones: Array.isArray(parsed.milestones) ? parsed.milestones : [],
    };
  } catch {
    return blank();
  }
}

const STEPS = ["Basics", "Story", "Socials", "Past work", "Rewards", "Income", "Funds", "Milestones", "Preview"] as const;

const FUND_STARTS: { id: string; label: string; parts: [string, number][] }[] = [
  { id: "music", label: "Music and live", parts: [["Events and venue", 35], ["Marketing and promotion", 30], ["Production", 25], ["Contingency", 10]] },
  { id: "series", label: "Series", parts: [["Production", 45], ["Talent and team", 25], ["Marketing and promotion", 20], ["Contingency", 10]] },
  { id: "game", label: "Game", parts: [["Equipment and tech", 45], ["Marketing and promotion", 25], ["Events and venue", 15], ["Production", 10], ["Contingency", 5]] },
  { id: "art", label: "Art", parts: [["Production", 40], ["Equipment and tech", 30], ["Marketing and promotion", 20], ["Contingency", 10]] },
  { id: "company", label: "Company", parts: [["Production", 40], ["Marketing and promotion", 30], ["Talent and team", 20], ["Contingency", 10]] },
];

const MILE_STARTS: { id: string; label: string; rows: Guide["milestones"] }[] = [
  { id: "music", label: "Music and live", rows: [{ phase: "Shows", title: "Book the rooms", targetDate: "", amountCad: "", percent: "" }] },
  { id: "series", label: "Series", rows: [{ phase: "Season", title: "Lock the episodes", targetDate: "", amountCad: "", percent: "" }] },
  { id: "game", label: "Game", rows: [{ phase: "Launch", title: "Ship the playable build", targetDate: "", amountCad: "", percent: "" }] },
  { id: "art", label: "Art", rows: [{ phase: "Show", title: "Install the work", targetDate: "", amountCad: "", percent: "" }] },
  { id: "company", label: "Company", rows: [{ phase: "Build", title: "Ship the next release", targetDate: "", amountCad: "", percent: "" }] },
];

const PitchGuidePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Guide>(loadGuide);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    const cover = draft.cover.startsWith("data:") || draft.cover.startsWith("blob:") ? "" : draft.cover;
    localStorage.setItem(KEY, JSON.stringify({ ...draft, cover }));
  }, [draft]);
  const fundTotal = draft.funds.reduce((sum, row) => sum + (Number(row.percent) || 0), 0);
  const missing = missingToPublish({
    cover: coverFile ? "chosen" : draft.cover,
    story: draft.story,
    goal: draft.goal,
    deadline: draft.deadline,
    socials: draft.socials,
    pastWork: draft.pastWork,
    fundsTotal: fundTotal,
  });

  const verify = async (index: number) => {
    const social = draft.socials[index];
    const { data, error } = await supabase.functions.invoke("verify-social-proof", { body: { platform: social.platform, url: social.url, code: social.code } });
    const next = [...draft.socials];
    next[index] = checkedSocial(social, error, data);
    setDraft({ ...draft, socials: next });
  };

  const publish = async () => {
    const gaps = publishGaps(Boolean(user), missing);
    if (gaps.length) {
      setNote(`Still needed: ${gaps.join(", ")}.`);
      return;
    }
    let cover = draft.cover;
    try {
      cover = await coverForPublish(user!.id, draft.cover, coverFile);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "The cover did not upload.");
      return;
    }
    const id = await savePitchDraft(user!.id, pitchFromGuide(draft, cover));
    const saved = await mergePitchConfig(id, { income: draft.income, allocation: draft.funds });
    if (saved) {
      setNote(saved);
      return;
    }
    await publishPitch(id);
    localStorage.removeItem(KEY);
    navigate(`/pitch/${id}`);
  };

  return (
    <div className="mx-auto max-w-2xl pb-24 text-[#231F20]">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Start a pitch · {step + 1} of {STEPS.length}</p>
      <h1 className="mt-3 font-display text-5xl">{STEPS[step]}</h1>
      <p className="mt-3 text-sm font-light text-[#231F20]/60">{missing.length ? `Still needed: ${missing.join(", ")}` : "Ready to publish."}</p>
      <div className="mt-8">
        {step === 0 && <Basics draft={draft} setDraft={setDraft} onCover={setCoverFile} />}
        {step === 1 && <Story draft={draft} setDraft={setDraft} />}
        {step === 2 && <SocialStep draft={draft} setDraft={setDraft} onVerify={verify} />}
        {step === 3 && <PastWork draft={draft} setDraft={setDraft} />}
        {step === 4 && <Rewards draft={draft} setDraft={setDraft} />}
        {step === 5 && <IncomeStep draft={draft} setDraft={setDraft} />}
        {step === 6 && <FundsStep draft={draft} setDraft={setDraft} />}
        {step === 7 && <MilestoneStep draft={draft} setDraft={setDraft} />}
        {step === 8 && <Preview draft={draft} />}
      </div>
      <div className="mt-10 flex gap-3">
        {step > 0 && <Button type="button" variant="outline" className="rounded-full" onClick={() => setStep(step - 1)}>Back</Button>}
        {step < STEPS.length - 1 && <Button type="button" className="rounded-full" onClick={() => setStep(step + 1)}>Continue</Button>}
        {step === STEPS.length - 1 && <Button type="button" className="rounded-full" disabled={missing.length > 0} onClick={() => { void publish(); }}>Publish</Button>}
      </div>
      {note && <p className="mt-4 text-sm">{note}</p>}
    </div>
  );
};

function Basics({ draft, setDraft, onCover }: { draft: Guide; setDraft: (next: Guide) => void; onCover: (file: File) => void }) {
  return (
    <div className="space-y-4">
      <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Project title" className="rounded-2xl" />
      <Input value={draft.tagline} onChange={(event) => setDraft({ ...draft, tagline: event.target.value })} placeholder="One line" className="rounded-2xl" />
      <Input value={draft.goal} onChange={(event) => setDraft({ ...draft, goal: event.target.value })} placeholder="Goal in CAD" inputMode="decimal" className="rounded-2xl" />
      <Input type="date" value={draft.deadline} onChange={(event) => setDraft({ ...draft, deadline: event.target.value })} className="rounded-2xl" />
      <Input value={draft.cover} onChange={(event) => setDraft({ ...draft, cover: event.target.value })} placeholder="Cover image link" className="rounded-2xl" />
      <label className="block text-sm font-light">Or choose a cover from this computer
        <input type="file" accept="image/*" className="mt-2 block text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; onCover(file); setDraft({ ...draft, cover: URL.createObjectURL(file) }); }} />
      </label>
      {draft.cover && <img src={draft.cover} alt="" className="aspect-video w-full rounded-2xl object-cover" />}
    </div>
  );
}

// Publish stops with a plain list when the person is signed out or a required piece is missing.
function publishGaps(signedIn: boolean, missing: string[]): string[] {
  if (signedIn) return missing;
  return ["Sign in to publish.", ...missing];
}

async function coverForPublish(userId: string, cover: string, file: File | null): Promise<string> {
  if (!file) return cover;
  return uploadCover(userId, file);
}

function pitchFromGuide(draft: Guide, cover: string) {
  return {
    title: draft.title || "Untitled pitch",
    summary: draft.tagline || draft.story.slice(0, 180),
    cover,
    goalCad: Number(draft.goal),
    deadline: new Date(draft.deadline).toISOString(),
    rewards: rewardsForPitch(draft.rewards),
    tokenizeInterest: false,
    milestones: draft.milestones,
  };
}

function rewardsForPitch(rewards: Guide["rewards"]) {
  return rewards
    .filter((item) => item.name && Number(item.min_cad) > 0)
    .map((item) => ({ name: item.name, min_cad: Number(item.min_cad), description: item.description, limit: null }));
}

async function uploadCover(userId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${userId}/pitch-covers/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("flow-uploads").upload(path, file, { contentType: file.type || "image/jpeg" });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from("flow-uploads").getPublicUrl(path);
  if (!data.publicUrl) throw new Error("The cover uploaded, but it has no public link.");
  return data.publicUrl;
}

async function mergePitchConfig(pitchId: string, patch: { income: IncomeStream[]; allocation: { label: string; percent: number }[] }): Promise<string> {
  const { data, error: readError } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
  if (readError) return readError.message;
  const current = data?.raise_config && typeof data.raise_config === "object" ? data.raise_config : {};
  const { error } = await supabase.from("pitches").update({
    raise_config: { ...(current as Record<string, unknown>), ...patch } as never,
  }).eq("id", pitchId);
  return error ? error.message : "";
}

function FundsStep({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  const total = draft.funds.reduce((sum, row) => sum + (Number(row.percent) || 0), 0);
  return (
    <div className="space-y-4">
      <p className="text-sm font-light text-[#231F20]/70">Start from a preset. The percents need to add up to 100.</p>
      <div className="flex flex-wrap gap-2">
        {FUND_STARTS.map((type) => (
          <button key={type.id} type="button" className="rounded-full bg-[#F4F6F7] px-3 py-2 text-sm" onClick={() => setDraft({ ...draft, funds: type.parts.map(([label, percent]) => ({ label, percent })) })}>{type.label}</button>
        ))}
      </div>
      <ul className="space-y-3">
        {draft.funds.map((row, index) => (
          <li key={`${row.label}-${index}`} className="grid grid-cols-[1fr_5rem] gap-2">
            <Input value={row.label} onChange={(event) => setDraft({ ...draft, funds: draft.funds.map((item, i) => i === index ? { ...item, label: event.target.value } : item) })} className="rounded-2xl" />
            <Input inputMode="numeric" value={String(row.percent)} onChange={(event) => setDraft({ ...draft, funds: draft.funds.map((item, i) => i === index ? { ...item, percent: Number(event.target.value) || 0 } : item) })} className="rounded-2xl" />
          </li>
        ))}
      </ul>
      <p className="text-sm tabular-nums">Total {total}%. {total === 100 ? "That adds up." : "It must equal 100."}</p>
    </div>
  );
}

function MilestoneStep({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm font-light text-[#231F20]/70">Name the beats that unlock the money. A preset is only a start.</p>
      <div className="flex flex-wrap gap-2">
        {MILE_STARTS.map((type) => (
          <button key={type.id} type="button" className="rounded-full bg-[#F4F6F7] px-3 py-2 text-sm" onClick={() => setDraft({ ...draft, milestones: type.rows.map((row) => ({ ...row })) })}>{type.label}</button>
        ))}
      </div>
      <ul className="space-y-3">
        {draft.milestones.map((row, index) => (
          <li key={`${row.phase}-${index}`} className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#231F20]/10">
            <Input value={row.phase} onChange={(event) => setDraft({ ...draft, milestones: draft.milestones.map((item, i) => i === index ? { ...item, phase: event.target.value } : item) })} placeholder="Phase" className="rounded-2xl" />
            <Input value={row.title} onChange={(event) => setDraft({ ...draft, milestones: draft.milestones.map((item, i) => i === index ? { ...item, title: event.target.value } : item) })} placeholder="What happens" className="rounded-2xl" />
            <button type="button" className="text-left text-xs underline" onClick={() => setDraft({ ...draft, milestones: draft.milestones.filter((_, i) => i !== index) })}>Remove</button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="rounded-full" onClick={() => setDraft({ ...draft, milestones: [...draft.milestones, { phase: "Next", title: "", targetDate: "", amountCad: "", percent: "" }] })}>Add a milestone</Button>
    </div>
  );
}

function IncomeStep({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm font-light text-[#231F20]/70">Pick a starting list. You can change every line. Leave numbers out unless you want them public.</p>
      <div className="flex flex-wrap gap-2">
        {INCOME_TYPES.map((type) => (
          <button key={type.id} type="button" className="rounded-full bg-[#F4F6F7] px-3 py-2 text-sm" onClick={() => setDraft({ ...draft, income: type.streams.map((row) => ({ ...row })) })}>{type.label}</button>
        ))}
      </div>
      <ul className="space-y-3">
        {draft.income.map((row, index) => (
          <li key={`${row.label}-${index}`} className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#231F20]/10">
            <Input value={row.label} onChange={(event) => setDraft({ ...draft, income: draft.income.map((item, i) => i === index ? { ...item, label: event.target.value } : item) })} className="rounded-2xl" />
            <Input value={row.detail} onChange={(event) => setDraft({ ...draft, income: draft.income.map((item, i) => i === index ? { ...item, detail: event.target.value } : item) })} className="rounded-2xl" />
            <select value={row.status} onChange={(event) => setDraft({ ...draft, income: draft.income.map((item, i) => i === index ? { ...item, status: event.target.value as IncomeStream["status"] } : item) })} className="h-10 rounded-2xl border border-input bg-background px-3 text-sm">
              <option>Live</option>
              <option>Testing</option>
              <option>Planned</option>
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Story({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  return <Textarea value={draft.story} onChange={(event) => setDraft({ ...draft, story: event.target.value })} rows={8} placeholder="The story, in plain words" className="rounded-2xl" />;
}

function SocialStep({ draft, setDraft, onVerify }: { draft: Guide; setDraft: (next: Guide) => void; onVerify: (index: number) => void }) {
  return (
    <ul className="space-y-6">
      {draft.socials.map((social, index) => (
        <li key={social.platform} className="rounded-[24px] bg-white/80 p-4 ring-1 ring-[#231F20]/10">
          <p className="text-sm font-medium capitalize">{social.platform}</p>
          <p className="mt-1 text-xs text-[#231F20]/50">Put {social.code} in the public bio, then check.</p>
          <Input value={social.url} onChange={(event) => updateSocial(draft, setDraft, index, { url: event.target.value })} placeholder="https://" className="mt-3 rounded-2xl" />
          <Input value={social.selfReported} onChange={(event) => updateSocial(draft, setDraft, index, { selfReported: event.target.value })} placeholder="Follower or view count, self-reported" className="mt-2 rounded-2xl" />
          <Button type="button" variant="outline" className="mt-3 rounded-full" onClick={() => onVerify(index)}>Check the code</Button>
          {social.verified && <p className="mt-2 text-xs uppercase tracking-[0.14em]">Verified · checked {social.checked}</p>}
          {social.reason && <p className="mt-2 text-xs font-light">{social.reason}</p>}
        </li>
      ))}
    </ul>
  );
}

function updateSocial(draft: Guide, setDraft: (next: Guide) => void, index: number, patch: Partial<Social>) {
  const socials = draft.socials.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item);
  setDraft({ ...draft, socials });
}

function PastWork({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  const row = draft.pastWork[0];
  return (
    <div className="space-y-3">
      <Input value={row.title} onChange={(event) => setDraft({ ...draft, pastWork: [{ ...row, title: event.target.value }] })} placeholder="Title of past work" className="rounded-2xl" />
      <Input value={row.url} onChange={(event) => setDraft({ ...draft, pastWork: [{ ...row, url: event.target.value }] })} placeholder="https:// link" className="rounded-2xl" />
    </div>
  );
}

function Rewards({ draft, setDraft }: { draft: Guide; setDraft: (next: Guide) => void }) {
  const row = draft.rewards[0];
  return (
    <div className="space-y-3">
      <Input value={row.name} onChange={(event) => setDraft({ ...draft, rewards: [{ ...row, name: event.target.value }] })} placeholder="Reward name" className="rounded-2xl" />
      <Input value={row.min_cad} onChange={(event) => setDraft({ ...draft, rewards: [{ ...row, min_cad: event.target.value }] })} placeholder="From, CAD" className="rounded-2xl" />
      <Input value={row.description} onChange={(event) => setDraft({ ...draft, rewards: [{ ...row, description: event.target.value }] })} placeholder="What they get" className="rounded-2xl" />
    </div>
  );
}

function Preview({ draft }: { draft: Guide }) {
  const pitch = useMemo(() => previewPitch(draft), [draft]);
  const content = useMemo(() => previewContent(draft), [draft]);
  return <DealRoom pitch={pitch} raised={0} canManage={false} onBack={() => undefined} contentOverride={content} mediaOverride={draft.cover ? [{ id: "cover", kind: "image", url: draft.cover, caption: "Cover", sort: 0, hero: true, fit: "cover" }] : []} />;
}

function previewPitch(draft: Guide): PitchRow {
  return {
    id: "preview",
    creator_id: "",
    slug: "preview",
    title: draft.title || "Untitled pitch",
    summary: draft.tagline,
    cover: draft.cover,
    goal_cad: Number(draft.goal) || 0,
    deadline: draft.deadline ? new Date(draft.deadline).toISOString() : new Date().toISOString(),
    rewards: draft.rewards.filter((item) => item.name).map((item) => ({ name: item.name, min_cad: Number(item.min_cad) || 0, description: item.description, limit: null })),
    tokenize_interest: false,
    status: "draft",
    is_demo: false,
    created_at: "",
    published_at: null,
    creator_name: null,
    story: draft.story,
  };
}

function previewContent(draft: Guide): DealContent {
  const reach: SourcedNumber[] = draft.socials.flatMap((social) => {
    if (!social.url && !social.selfReported) return [];
    return [{
      label: social.platform,
      value: social.followers || social.selfReported,
      source: social.platform,
      asOf: social.checked,
      verified: social.verified,
      selfReported: !social.verified && !!social.selfReported,
    }];
  });
  return {
    tagline: draft.tagline,
    overview: draft.story,
    fans: { story: draft.story, rewards: previewPitch(draft).rewards, refund_note: "If the goal isn't met, you're fully refunded." },
    brands: { audience: "", reach, deliverables: [], packages: [], timeline: "", past_brand_work: draft.pastWork.filter((item) => item.url).map((item) => ({ title: item.title || item.url, url: item.url })), media_kit_points: [] },
    investors: { opportunity: draft.tagline, business_model: "", traction: reach, use_of_funds: [], milestones: [], team: [], risks: [], terms_note: "" },
    faq: [{ q: "What if the goal is missed?", a: "Fan pledges are fully refunded." }],
    sources: [],
  };
}

export default PitchGuidePage;
