/** Launch helper cards. The page file only chooses a project and opens this flow. */
import { ProgressPill, SelectPill } from "@/components/motion/Tactile";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Banknote, Check, CircleHelp, Download, Eye, HeartHandshake, ShieldAlert,
} from "lucide-react";
import BackerShell from "@/components/backer/BackerShell";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import { BackerNotice, BackerNotFound, Block, DeskSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import CopyButton from "@/components/launch/CopyButton";
import { useAuthGate } from "@/components/AuthGateDialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import {
  DESCRIPTION_MAX, LAUNCH_RAILS_NOTE, LAUNCH_STEPS, TICKER_MAX, clampDescription, cleanTickerInput, deriveLaunchTicker,
  isValidMint, launchCover, launchState, launchStep, linkedTokenPatch, projectLinks, tickerError,
} from "@/lib/launch-helper";
import { invalidateTokenAttachmentQueries } from "@/lib/token-attachment";
import { COIN_LAUNCH_ENABLED } from "@/lib/feature-flags";

const SIGN_IN_PROMPT = "Sign in to launch your own";
const SUBTITLE = "Rhoze is about people backing each other. Tokenization is an optional extra layer if you want it.";
const PROJECT_FIELDS =
  "id, title, description, user_id, is_public, cover_image_url, pitch_media_url, public_slug, linked_token_mint, linked_token_ticker, linked_token_name";

const GUIDE = [
  { icon: HeartHandshake, title: "What it can do", body: "Give supporters community perks and a way to follow along." },
  { icon: Banknote, title: "What you don’t need it for", body: "CAD-first backing and collaborator payouts keep working fine without tokenization." },
  { icon: ShieldAlert, title: "What it isn’t", body: "Not a financial promise. No guaranteed value or returns, and Rhozeland doesn’t promise price or liquidity." },
];

const CARD_TITLES = ["Create the project", "Pitch and goal", "Optional bonding-curve launch", "Live chart and curation hub"];

const usd = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });

const slide = {
  enter: (offset: number) => ({ opacity: 0, x: offset }),
  center: { opacity: 1, x: 0 },
  exit: (offset: number) => ({ opacity: 0, x: -offset }),
};

const Field = ({ label, copy, children }: { label: string; copy: string; children: React.ReactNode }) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <p className="rz-desk-meta">{label}</p>
      <CopyButton value={copy} label={label} />
    </div>
    <div className="mt-1.5">{children}</div>
  </div>
);

interface PickerItem { id: string; title: string; mine: boolean; cover: string | null }

export const LaunchFlow = ({ projectId, picker }: { projectId: string; picker: PickerItem[] }) => {
  const model = useLaunchFlowModel(projectId, picker);
  if (model.gate) return model.gate;
  return (
    <BackerShell hasPrice={model.hasPrice}>
      <LaunchCard {...model.card} />
    </BackerShell>
  );
};

/** Queries, form state, and the mint link stay here so LaunchFlow only chooses the screen. */
function useLaunchFlowModel(projectId: string, picker: PickerItem[]) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const reduceMotion = useReducedMotion();
  const stepState = useLaunchStep();
  const draft = useLaunchDraft(projectId);
  const projectQuery = useLaunchProject(projectId);
  const project = projectQuery.data;
  const mint = project?.linked_token_mint ?? null;
  const link = useLaunchLink({ projectId, ticker: draft.ticker, title: project?.title ?? "", onSaved: draft.clearMint });
  const priceQuery = useLaunchPrice(mint, !!user);
  useLaunchProjectDraft(project, draft);
  useLaunchMintReset(projectId, draft, link.reset);
  const gate = launchProjectGate(projectQuery, project) ?? missingProject(project);
  if (gate || !project) return { gate: gate ?? <BackerShell><BackerNotFound /></BackerShell>, hasPrice: false, card: null as never };
  return launchReadyModel({ projectId, picker, user, requireAuth, reduceMotion, stepState, draft, project, mint, link, priceQuery });
}

function missingProject(project: unknown) {
  if (project) return null;
  return <BackerShell><BackerNotFound /></BackerShell>;
}

function useLaunchProject(projectId: string) {
  return useQuery({
    queryKey: ["launch-project", projectId],
    // Keeps the card in place while a newly picked project loads.
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select(PROJECT_FIELDS).eq("id", projectId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

function useLaunchPrice(mint: string | null, signedIn: boolean) {
  // Same quote call the Backer desk uses. A token price needs a signed-in caller.
  return useQuery({
    queryKey: ["coingecko-quote", 1, "usd", mint, signedIn],
    enabled: signedIn && !!mint,
    staleTime: 30_000,
    retry: false,
    queryFn: () => invokeEdge<BackerQuote>("coingecko-quote", { amount: 1, currency: "usd", mint }),
  });
}

function useLaunchStep() {
  const [searchParams, setSearchParams] = useSearchParams();
  const step = launchStep(searchParams.get("step"));
  const lastStep = useRef(step);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);
  const goTo = (next: number) =>
    setSearchParams((prev) => stepParams(prev, next), { replace: true });
  return { step, lastStep, headingRef, goTo };
}

function stepParams(prev: URLSearchParams, next: number) {
  const params = new URLSearchParams(prev);
  if (next <= 1) params.delete("step");
  else params.set("step", String(Math.min(LAUNCH_STEPS, next)));
  return params;
}

function useLaunchDraft(projectId: string) {
  const [ticker, setTicker] = useState("");
  const [story, setStory] = useState("");
  const [mintDraft, setMintDraft] = useState("");
  const [mintError, setMintError] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const clearMint = () => setMintDraft("");
  return { projectId, ticker, setTicker, story, setStory, mintDraft, setMintDraft, mintError, setMintError, guideOpen, setGuideOpen, clearMint };
}

function useLaunchProjectDraft(project: { id: string; title: string; description: string | null; linked_token_ticker: string | null } | null | undefined, draft: ReturnType<typeof useLaunchDraft>) {
  useEffect(() => {
    if (!project) return;
    draft.setTicker(launchTickerSeed(project));
    draft.setStory(clampDescription(project.description));
    document.title = `${project.title} · Rhoze Launch Helper`;
  }, [project?.id, project?.title, project?.description, project?.linked_token_ticker]);
}

function launchTickerSeed(project: { title: string; linked_token_ticker: string | null }) {
  if (!project.linked_token_ticker) return deriveLaunchTicker(project.title);
  return cleanTickerInput(project.linked_token_ticker) || deriveLaunchTicker(project.title);
}

function useLaunchMintReset(projectId: string, draft: ReturnType<typeof useLaunchDraft>, resetLink: () => void) {
  // A newly picked project starts with a clean link form.
  useEffect(() => {
    draft.setMintDraft("");
    draft.setMintError("");
    resetLink();
    // Setters stay stable. The project id is what should clear the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, resetLink]);
}

function useLaunchLink({ projectId, ticker, title, onSaved }: { projectId: string; ticker: string; title: string; onSaved: () => void }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (nextMint: string) => {
      const { data, error } = await supabase
        .from("projects")
        .update(linkedTokenPatch({ mint: nextMint, ticker, name: title }))
        .eq("id", projectId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Not saved");
    },
    onSuccess: async (_data, nextMint) => {
      onSaved();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["launch-project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["backer-project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] }),
        invalidateTokenAttachmentQueries(queryClient, { targetType: "project", targetId: projectId }, nextMint),
      ]);
    },
  });
}

function launchReadyModel(input: {
  projectId: string;
  picker: PickerItem[];
  user: { id: string } | null;
  requireAuth: (prompt: string) => boolean;
  reduceMotion: boolean | null;
  stepState: ReturnType<typeof useLaunchStep>;
  draft: ReturnType<typeof useLaunchDraft>;
  project: NonNullable<ReturnType<typeof useLaunchProject>["data"]>;
  mint: string | null;
  link: ReturnType<typeof useLaunchLink>;
  priceQuery: ReturnType<typeof useLaunchPrice>;
}) {
  const view = launchView(input);
  return {
    gate: null,
    hasPrice: view.state === "linked" && typeof view.tokenUsd === "number",
    card: launchCardProps(input, view),
  };
}

function launchView(input: Parameters<typeof launchReadyModel>[0]) {
  const cover = launchCover(input.project);
  const links = projectLinks(input.project);
  const linksText = links.map((item) => item.url).join("\n");
  const tickerIssue = tickerError(input.draft.ticker);
  const tokenUsd = launchTokenUsd(input.priceQuery);
  const state = launchState({ signedIn: !!input.user, mint: input.mint, tokenUsd: input.priceQuery.error ? undefined : tokenUsd });
  return { cover, links, linksText, tickerIssue, tokenUsd, state };
}

function launchTokenUsd(priceQuery: ReturnType<typeof useLaunchPrice>) {
  if (!priceQuery.data) return undefined;
  return priceQuery.data.token?.usd ?? null;
}

function launchCardProps(input: Parameters<typeof launchReadyModel>[0], view: ReturnType<typeof launchView>) {
  const current = input.project.id === input.projectId;
  const isOwner = current && !!input.user && input.project.user_id === input.user.id;
  return {
    projectId: input.projectId,
    project: input.project,
    step: input.stepState.step,
    offset: launchOffset(input.reduceMotion, input.stepState.step, input.stepState.lastStep.current),
    reduceMotion: !!input.reduceMotion,
    headingRef: input.stepState.headingRef,
    goTo: input.stepState.goTo,
    choices: launchChoices(input.picker, input.project, input.user),
    guideOpen: input.draft.guideOpen,
    setGuideOpen: input.draft.setGuideOpen,
    signedIn: !!input.user,
    requireAuth: input.requireAuth,
    ticker: input.draft.ticker,
    setTicker: input.draft.setTicker,
    tickerIssue: view.tickerIssue,
    story: input.draft.story,
    setStory: input.draft.setStory,
    cover: view.cover,
    links: view.links,
    linksText: view.linksText,
    checklist: launchChecklist(input.project.title, input.draft, view),
    state: view.state,
    mint: input.mint,
    priceQuery: input.priceQuery,
    tokenUsd: view.tokenUsd,
    mintDraft: input.draft.mintDraft,
    setMintDraft: input.draft.setMintDraft,
    mintError: input.draft.mintError,
    setMintError: input.draft.setMintError,
    submitMint: mintSubmit({ requireAuth: input.requireAuth, isOwner, draft: input.draft, tickerIssue: view.tickerIssue, link: input.link }),
    link: input.link,
    isOwner,
    current,
  };
}

function launchOffset(reduceMotion: boolean | null, step: number, lastStep: number) {
  if (reduceMotion) return 0;
  if (step >= lastStep) return 28;
  return -28;
}

function launchChoices(picker: PickerItem[], project: { id: string; title: string; user_id: string; cover_image_url: string | null }, user: { id: string } | null | undefined) {
  if (picker.some((item) => item.id === project.id)) return picker;
  // The project in the address always shows in the list, even when it is not among the latest.
  return [{ id: project.id, title: project.title, mine: !!user && project.user_id === user.id, cover: launchChoiceCover(project.cover_image_url) }, ...picker];
}

function launchChoiceCover(cover: string | null) {
  if (/^https:/i.test(cover ?? "")) return cover;
  return null;
}

function launchChecklist(title: string, draft: ReturnType<typeof useLaunchDraft>, view: ReturnType<typeof launchView>) {
  return [
    { label: "Name", value: title, ready: !!title },
    { label: "Ticker", value: draft.ticker, ready: !view.tickerIssue },
    { label: "Description", value: draft.story, ready: !!draft.story },
    { label: "Image", value: view.cover ?? "", shown: "Cover artwork link", ready: !!view.cover },
    { label: "Links", value: view.linksText, ready: true },
  ];
}

function mintSubmit({
  requireAuth, isOwner, draft, tickerIssue, link,
}: {
  requireAuth: (prompt: string) => boolean;
  isOwner: boolean;
  draft: ReturnType<typeof useLaunchDraft>;
  tickerIssue: string | null;
  link: ReturnType<typeof useLaunchLink>;
}) {
  return (event: React.FormEvent) => {
    event.preventDefault();
    const blocked = mintBlock({ requireAuth, isOwner, mint: draft.mintDraft, tickerIssue });
    if (blocked.stop) return;
    if (blocked.error) {
      draft.setMintError(blocked.error);
      return;
    }
    draft.setMintError("");
    link.mutate(draft.mintDraft.trim());
  };
}

function mintBlock({
  requireAuth, isOwner, mint, tickerIssue,
}: {
  requireAuth: (prompt: string) => boolean;
  isOwner: boolean;
  mint: string;
  tickerIssue: string | null;
}) {
  if (!requireAuth(SIGN_IN_PROMPT) || !isOwner) return { stop: true, error: "" };
  if (!isValidMint(mint.trim())) return { stop: false, error: "That doesn’t look like a Solana mint address." };
  if (tickerIssue) return { stop: false, error: "Fix the ticker on card 2 first." };
  return { stop: false, error: "" };
}

/** The helper card itself. LaunchFlow keeps the queries and the form state. */
function LaunchCard(props: {
  projectId: string;
  project: { id: string; title: string; user_id: string; linked_token_ticker: string | null; cover_image_url: string | null };
  step: number;
  offset: number;
  reduceMotion: boolean;
  headingRef: React.RefObject<HTMLHeadingElement>;
  goTo: (next: number) => void;
  choices: PickerItem[];
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  signedIn: boolean;
  requireAuth: (prompt: string) => boolean;
  ticker: string;
  setTicker: (value: string) => void;
  tickerIssue: string | null;
  story: string;
  setStory: (value: string) => void;
  cover: string | null;
  links: { label: string; url: string }[];
  linksText: string;
  checklist: { label: string; value: string; ready: boolean; shown?: string }[];
  state: string;
  mint: string | null;
  priceQuery: { isLoading: boolean; isError: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };
  tokenUsd: number | null | undefined;
  mintDraft: string;
  setMintDraft: (value: string) => void;
  mintError: string;
  setMintError: (value: string) => void;
  submitMint: (event: React.FormEvent) => void;
  link: { isPending: boolean; error: unknown; isSuccess: boolean };
  isOwner: boolean;
  current: boolean;
}) {
  const { projectId, project, step, offset, reduceMotion, headingRef, goTo } = props;
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <Link to={`/backer/${projectId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Backer desk
      </Link>
      <section className="rz-desk-section backer-card mt-4 flex flex-col" aria-label="Rhoze Launch Helper">
        <LaunchProgress step={step} goTo={goTo} />
        <div className="-mx-1 overflow-hidden px-1 pb-1">
          <AnimatePresence mode="wait" initial={false} custom={offset}>
            <motion.div
              key={step}
              custom={offset}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              className="min-h-[24rem] pt-4"
            >
              {step > 1 && <p className="truncate text-sm text-muted-foreground">{project.title}</p>}
              <h1 ref={headingRef} tabIndex={-1} className="font-display !text-[28px] leading-tight outline-none">{CARD_TITLES[step - 1]}</h1>
              <LaunchStep {...props} />
            </motion.div>
          </AnimatePresence>
        </div>
        <LaunchNav step={step} projectId={projectId} goTo={goTo} />
      </section>
    </div>
  );
}

function LaunchProgress({ step, goTo }: { step: number; goTo: (next: number) => void }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="rz-desk-meta">Launch Helper · DevNet · Pre-Audit</p>
        <p className="rz-desk-meta tabular-nums" aria-live="polite">Step {step} of {LAUNCH_STEPS}</p>
      </div>
      <div className="mt-3 flex gap-2" aria-label="Progress">
        {CARD_TITLES.map((title, index) => {
          const number = index + 1;
          return (
            <SelectPill key={title} active={number === step} layoutId="launch-helper-step" onClick={() => goTo(number)} ariaLabel={`Card ${number}: ${title}`} className="flex-1 px-2">
              {number}
            </SelectPill>
          );
        })}
      </div>
      <div className="mt-3">
        <ProgressPill value={(step / LAUNCH_STEPS) * 100} label={`${step}/${LAUNCH_STEPS}`} />
      </div>
    </>
  );
}

function LaunchNav({ step, projectId, goTo }: { step: number; projectId: string; goTo: (next: number) => void }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
      <Button type="button" variant="ghost" size="sm" disabled={step === 1} onClick={() => goTo(step - 1)} className="gap-1.5">
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Button>
      {step < LAUNCH_STEPS ? (
        <Button type="button" size="sm" onClick={() => goTo(step + 1)} className="gap-1.5 px-5">
          Next <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      ) : (
        <Button asChild size="sm" className="gap-1.5 px-5"><Link to={`/backer/${projectId}`}>Done <Check className="h-3.5 w-3.5" /></Link></Button>
      )}
    </div>
  );
}
function launchProjectGate(projectQuery: { isLoading: boolean; isError: boolean; error: unknown; isFetching: boolean; refetch: () => unknown }, project: unknown) {
  if (isBusy(projectQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (projectQuery.error) return <BackerShell><BackerNotice message={plainError(projectQuery.error, "This project couldn’t load.")} onRetry={() => { void projectQuery.refetch(); }} retrying={projectQuery.isFetching} /></BackerShell>;
  if (!project) return <BackerShell><BackerNotFound /></BackerShell>;
  return null;
}

/** One card of the launch helper. The parent keeps the step and the form state. */
function LaunchStep(props: {
  step: number;
  projectId: string;
  project: { id: string; title: string; user_id: string; linked_token_ticker: string | null; cover_image_url: string | null };
  choices: PickerItem[];
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  signedIn: boolean;
  requireAuth: (prompt: string) => boolean;
  ticker: string;
  setTicker: (value: string) => void;
  tickerIssue: string | null;
  story: string;
  setStory: (value: string) => void;
  cover: string | null;
  links: { url: string }[];
  linksText: string;
  checklist: { label: string; value: string; ready: boolean; shown?: string }[];
  goTo: (step: number) => void;
  state: string;
  mint: string | null;
  priceQuery: { isLoading: boolean; isError: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };
  tokenUsd: number | null | undefined;
  mintDraft: string;
  setMintDraft: (value: string) => void;
  mintError: string;
  setMintError: (value: string) => void;
  submitMint: (event: React.FormEvent) => void;
  link: { isPending: boolean; error: unknown; isSuccess: boolean };
  isOwner: boolean;
  current: boolean;
}) {
  if (props.step === 1) return <PickStep {...props} />;
  if (props.step === 2) return <DetailsStep {...props} />;
  if (props.step === 3) return <ChecklistStep checklist={props.checklist} goTo={props.goTo} />;
  return <MintStep {...props} />;
}

function PickStep({ projectId, choices, guideOpen, setGuideOpen, signedIn, requireAuth }: Parameters<typeof LaunchStep>[0]) {
  return (
    <div>
      <p className="mt-2 text-sm text-muted-foreground">{SUBTITLE}</p>
      <nav aria-label="Choose a project" className="mt-5">
        <ul className="-mx-1 max-h-64 space-y-2 overflow-y-auto px-1 py-1">
          {choices.map((item) => <ProjectChoice key={item.id} item={item} on={item.id === projectId} />)}
        </ul>
      </nav>
      <TokenGuide open={guideOpen} onOpenChange={setGuideOpen} />
      <GuestNote signedIn={signedIn} requireAuth={requireAuth} />
    </div>
  );
}

function ProjectChoice({ item, on }: { item: PickerItem; on: boolean }) {
  return (
    <li>
      <SelectPill href={`/launch-helper/${item.id}`} replace active={on} layoutId="launch-helper-choice" className="h-auto w-full justify-start py-2">
        <span className="flex w-full items-center gap-3 text-left">
          <ChoiceCover cover={item.cover} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{item.title}</span>
            {item.mine && <span className="block text-xs opacity-70">Yours</span>}
          </span>
          {on && <Check className="h-3.5 w-3.5 shrink-0" />}
        </span>
      </SelectPill>
    </li>
  );
}

function ChoiceCover({ cover }: { cover: string | null }) {
  if (cover) return <img src={cover} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-xl object-cover" />;
  return <span className="rz-cover-fallback h-11 w-11 shrink-0 rounded-xl" aria-hidden />;
}

function TokenGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="mt-5">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">Tokenizing gives supporters an optional token tied to this project, so they can follow along and share in community perks.</p>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="outline" size="icon" aria-label="What tokenizing means" className="h-8 w-8 shrink-0">
            <CircleHelp className="h-4 w-4" />
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <div className="mt-3 rounded-2xl bg-muted px-4 py-4">
          <h2 className="text-sm font-medium">What tokenizing a project means (and doesn’t do)</h2>
          <ul className="mt-3 space-y-3">
            {GUIDE.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-card"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function GuestNote({ signedIn, requireAuth }: { signedIn: boolean; requireAuth: (prompt: string) => boolean }) {
  if (signedIn) return null;
  return (
    <p role="status" className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <Eye className="h-3.5 w-3.5 shrink-0" />
      <span>Preview only. Nothing here changes this project.</span>
      <button type="button" onClick={() => requireAuth(SIGN_IN_PROMPT)} className="font-medium text-foreground underline underline-offset-4">{SIGN_IN_PROMPT}</button>
    </p>
  );
}

function DetailsStep({ project, ticker, setTicker, tickerIssue, story, setStory, cover, links, linksText }: Parameters<typeof LaunchStep>[0]) {
  return (
    <div className="mt-5 space-y-5">
      <Field label="Token name" copy={project.title}><p className="text-base">{project.title}</p></Field>
      <Field label="Suggested ticker" copy={tickerIssue ? "" : ticker}>
        <Input aria-label="Ticker" aria-invalid={!!tickerIssue} value={ticker} maxLength={TICKER_MAX} onChange={(event) => setTicker(cleanTickerInput(event.target.value))} className="max-w-[12rem] bg-card tabular-nums uppercase" />
        <p className="mt-1.5 text-xs text-muted-foreground">{tickerIssue ?? "3–6 letters. Edit it if you like."}</p>
      </Field>
      <Field label="Description / story" copy={story}>
        <Textarea aria-label="Description" value={story} maxLength={DESCRIPTION_MAX} rows={3} onChange={(event) => setStory(event.target.value.slice(0, DESCRIPTION_MAX))} className="bg-card" />
        <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">{story.length} / {DESCRIPTION_MAX}</p>
      </Field>
      <Field label="Cover artwork" copy={cover ?? ""}><CoverField cover={cover} title={project.title} /></Field>
      <Field label="Project links" copy={linksText}>
        <ul className="space-y-1 text-sm">{links.map((item) => <li key={item.url} className="break-all text-muted-foreground">{item.url}</li>)}</ul>
      </Field>
    </div>
  );
}

function CoverField({ cover, title }: { cover: string | null; title: string }) {
  if (!cover) return <p className="text-sm text-muted-foreground">This project has no cover image yet. Add one on the project page first.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <img src={cover} alt={`${title} cover`} className="rz-desk-media h-20 w-20 rounded-2xl object-cover" />
      <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-3 text-xs">
        <a href={cover} download target="_blank" rel="noopener noreferrer"><Download className="h-3.5 w-3.5" /> Download</a>
      </Button>
    </div>
  );
}

function ChecklistStep({ checklist, goTo }: { checklist: { label: string; value: string; ready: boolean; shown?: string }[]; goTo: (step: number) => void }) {
  return (
    <div>
      <p className="mt-2 text-sm text-muted-foreground">Your details are ready. Copy anything the launch page doesn’t fill in for you.</p>
      <ul className="mt-3 divide-y divide-border">
        {checklist.map((item) => <ChecklistRow key={item.label} item={item} />)}
      </ul>
      <p className="mt-4 rounded-full rhoze-gradient px-3 py-1 text-center text-xs font-medium">DevNet · Pre-Audit</p>
      <p className="mt-3 text-sm text-muted-foreground">Optional bonding-curve launch and the first buy stay on Solana DevNet until the mainnet audit. Come back here and paste the mint.</p>
      <Button type="button" className="mt-4 w-full" onClick={() => goTo(4)}>Continue to the mint</Button>
      <p className="mt-2 text-center text-xs text-muted-foreground">{LAUNCH_RAILS_NOTE}</p>
    </div>
  );
}

function ChecklistRow({ item }: { item: { label: string; value: string; ready: boolean; shown?: string } }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.ready ? "bg-brand-mint/30" : "bg-muted"}`}>{item.ready && <Check className="h-3.5 w-3.5" />}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{item.label}</span>
        <span className="block truncate text-xs text-muted-foreground">{item.ready ? (item.shown ?? item.value) : "Missing"}</span>
      </span>
      <CopyButton value={item.ready ? item.value : ""} label={item.label} />
    </li>
  );
}

function MintStep(props: Parameters<typeof LaunchStep>[0]) {
  return (
    <div>
      <MintStatus {...props} />
      <MintForm {...props} />
    </div>
  );
}

function MintStatus({ state, mint, project, signedIn, priceQuery, tokenUsd }: Parameters<typeof LaunchStep>[0]) {
  return (
    <div className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm" role="status">
      {state === "guest" && <p className="text-muted-foreground">Preview only. {SIGN_IN_PROMPT}.</p>}
      {state === "not-launched" && <p className="text-muted-foreground">This project isn’t tokenized yet.</p>}
      {mint && <LinkedMint mint={mint} ticker={project.linked_token_ticker} signedIn={signedIn} priceQuery={priceQuery} tokenUsd={tokenUsd} state={state} />}
    </div>
  );
}

function LinkedMint({ mint, ticker, signedIn, priceQuery, tokenUsd, state }: { mint: string; ticker: string | null; signedIn: boolean; priceQuery: Parameters<typeof LaunchStep>[0]["priceQuery"]; tokenUsd: number | null | undefined; state: string }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 font-medium">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-mint/30 px-2.5 py-0.5 text-xs"><Check className="h-3 w-3" /> Tokenized</span>
        {ticker ? `$${ticker}` : "Token linked"}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <p className="min-w-0 flex-1 break-all text-xs tabular-nums text-muted-foreground">{mint}</p>
        <CopyButton value={mint} label="mint address" />
      </div>
      <div className="mt-3 border-t border-border pt-3"><PriceLine signedIn={signedIn} priceQuery={priceQuery} tokenUsd={tokenUsd} state={state} /></div>
    </>
  );
}

function PriceLine({ signedIn, priceQuery, tokenUsd, state }: { signedIn: boolean; priceQuery: Parameters<typeof LaunchStep>[0]["priceQuery"]; tokenUsd: number | null | undefined; state: string }) {
  if (!signedIn) return <p className="text-muted-foreground">Sign in to see live pricing for this token.</p>;
  if (isBusy(priceQuery)) return <Block className="h-5 w-40" />;
  if (priceQuery.error) return <BackerNotice message={plainError(priceQuery.error, "Live pricing couldn’t load.")} onRetry={() => { void priceQuery.refetch(); }} retrying={priceQuery.isFetching} />;
  if (state === "linked" && typeof tokenUsd === "number") {
    return (<><p className="text-lg tabular-nums">{usd(tokenUsd)} <span className="text-xs text-muted-foreground">USD per token</span></p><CoinGeckoCredit className="mt-1" /></>);
  }
  return <p className="text-muted-foreground">Pricing pending. CoinGecko may not list a brand-new token right away, so no price is shown until it does.</p>;
}

function MintForm({ mint, mintDraft, setMintDraft, mintError, setMintError, submitMint, link, signedIn, isOwner, current }: Parameters<typeof LaunchStep>[0]) {
  const locked = signedIn && !isOwner;
  return (
    <form onSubmit={submitMint} className="mt-4" noValidate>
      <label htmlFor="launch-mint" className="rz-desk-meta">Mint address</label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <Input id="launch-mint" value={mintDraft} onChange={(event) => { setMintDraft(event.target.value); setMintError(""); }} placeholder="Solana mint address" autoComplete="off" spellCheck={false} aria-invalid={!!mintError} disabled={locked} className="bg-card text-xs tabular-nums" />
        <Button type="submit" className="shrink-0" disabled={link.isPending || locked}>{mint ? "Update link" : "Link & activate"}</Button>
      </div>
      {mintError && <p role="alert" className="mt-2 text-sm text-destructive">{mintError}</p>}
      {link.error ? <BackerNotice className="mt-3" message={plainError(link.error, "The token couldn’t be linked. Try again.")} /> : null}
      {link.isSuccess && !link.isPending && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-mint/30"><Check className="h-3.5 w-3.5" /></span>
          Done. Linked, and live pricing is on for this project.
        </p>
      )}
      <MintOwnerNote signedIn={signedIn} current={current} isOwner={isOwner} />
    </form>
  );
}

function MintOwnerNote({ signedIn, current, isOwner }: { signedIn: boolean; current: boolean; isOwner: boolean }) {
  if (!signedIn) return <p className="mt-2 text-xs text-muted-foreground">{SIGN_IN_PROMPT}. Linking is for the project’s owner.</p>;
  if (current && !isOwner) return <p className="mt-2 text-xs text-muted-foreground">Only this project’s owner can link a token.</p>;
  return null;
}
