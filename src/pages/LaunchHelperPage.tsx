/**
 * RhozeOS Launch Helper: an optional, guided way to launch a project coin.
 * Guests can read the whole flow from a real public project. Only the
 * project owner can link a mint, through the same linked_token_* fields the
 * Backer desk already writes.
 */
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, Banknote, Check, Download, ExternalLink, Eye, HeartHandshake, Link2, PencilLine, Rocket, ShieldAlert,
} from "lucide-react";
import BackerShell from "@/components/backer/BackerShell";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import { BackerNotice, BackerNotFound, Block, DeskSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import CopyButton from "@/components/launch/CopyButton";
import { useAuthGate } from "@/components/AuthGateDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import {
  DESCRIPTION_MAX, LAUNCH_RAILS_NOTE, TICKER_MAX, clampDescription, cleanTickerInput, deriveLaunchTicker,
  isValidMint, launchCover, launchState, launchUrl, linkedTokenPatch, projectLinks, tickerError,
} from "@/lib/launch-helper";
import { invalidateTokenAttachmentQueries } from "@/lib/token-attachment";

const SIGN_IN_PROMPT = "Sign in to launch your own";
const PROJECT_FIELDS =
  "id, title, description, user_id, is_public, cover_image_url, pitch_media_url, public_slug, linked_token_mint, linked_token_ticker, linked_token_name";

const GUIDE = [
  { icon: HeartHandshake, title: "What it can do", body: "Give supporters community perks and a way to follow along." },
  { icon: Banknote, title: "What you don’t need it for", body: "CAD-first backing and collaborator payouts keep working fine without tokenization." },
  { icon: ShieldAlert, title: "What it isn’t", body: "Not a financial promise. No guaranteed value or returns, and Rhozeland doesn’t promise price or liquidity." },
];

const STEPS = [
  { icon: PencilLine, label: "Review" },
  { icon: Rocket, label: "Launch" },
  { icon: Link2, label: "Link" },
];

const usd = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });

const Field = ({ label, copy, children }: { label: string; copy: string; children: React.ReactNode }) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <p className="rz-desk-meta">{label}</p>
      <CopyButton value={copy} label={label} />
    </div>
    <div className="mt-2">{children}</div>
  </div>
);

interface PickerItem { id: string; title: string; mine: boolean }

const LaunchHelper = ({ projectId, picker }: { projectId: string; picker?: PickerItem[] }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const step = Math.min(3, Math.max(1, Number(searchParams.get("step")) || 1));
  const [ticker, setTicker] = useState("");
  const [story, setStory] = useState("");
  const [mintDraft, setMintDraft] = useState("");
  const [mintError, setMintError] = useState("");

  const projectQuery = useQuery({
    queryKey: ["launch-project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select(PROJECT_FIELDS).eq("id", projectId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const project = projectQuery.data;
  const mint = project?.linked_token_mint ?? null;
  const isOwner = !!user && project?.user_id === user.id;

  useEffect(() => {
    if (!project) return;
    setTicker(project.linked_token_ticker ? cleanTickerInput(project.linked_token_ticker) || deriveLaunchTicker(project.title) : deriveLaunchTicker(project.title));
    setStory(clampDescription(project.description));
    document.title = `${project.title} · RhozeOS Launch Helper`;
  }, [project?.id, project?.title, project?.description, project?.linked_token_ticker]);

  // Same quote call the Backer desk uses. A token price needs a signed-in caller.
  const priceQuery = useQuery({
    queryKey: ["coingecko-quote", 1, "usd", mint, !!user],
    enabled: !!user && !!mint,
    staleTime: 30_000,
    retry: false,
    queryFn: () => invokeEdge<BackerQuote>("coingecko-quote", { amount: 1, currency: "usd", mint }),
  });

  const link = useMutation({
    mutationFn: async (nextMint: string) => {
      const { data, error } = await supabase
        .from("projects")
        .update(linkedTokenPatch({ mint: nextMint, ticker, name: project?.title ?? "" }))
        .eq("id", projectId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Not saved");
    },
    onSuccess: async (_data, nextMint) => {
      setMintDraft("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["launch-project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["backer-project", projectId] }),
        queryClient.invalidateQueries({ queryKey: ["collab-project", projectId] }),
        invalidateTokenAttachmentQueries(queryClient, { targetType: "project", targetId: projectId }, nextMint),
      ]);
    },
  });

  if (isBusy(projectQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (projectQuery.error) return <BackerShell><BackerNotice message={plainError(projectQuery.error, "This project couldn’t load.")} onRetry={() => { void projectQuery.refetch(); }} retrying={projectQuery.isFetching} /></BackerShell>;
  if (!project) return <BackerShell><BackerNotFound /></BackerShell>;

  const cover = launchCover(project);
  const links = projectLinks(project);
  const linksText = links.map((item) => item.url).join("\n");
  const tickerIssue = tickerError(ticker);
  const tokenUsd = priceQuery.data ? priceQuery.data.token?.usd ?? null : undefined;
  const state = launchState({ signedIn: !!user, mint, tokenUsd: priceQuery.error ? undefined : tokenUsd });
  const outbound = launchUrl({ name: project.title, ticker, description: story, cover });

  const goTo = (next: number) =>
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      if (next <= 1) params.delete("step"); else params.set("step", String(next));
      return params;
    }, { replace: true });

  const submitMint = (event: React.FormEvent) => {
    event.preventDefault();
    if (!requireAuth(SIGN_IN_PROMPT)) return;
    if (!isOwner) return;
    const next = mintDraft.trim();
    if (!isValidMint(next)) { setMintError("That doesn’t look like a Solana mint address."); return; }
    if (tickerIssue) { setMintError("Fix the ticker in step 1 first."); return; }
    setMintError("");
    link.mutate(next);
  };

  const checklist = [
    { label: "Name", value: project.title, ready: !!project.title },
    { label: "Ticker", value: ticker, ready: !tickerIssue },
    { label: "Description", value: story, ready: !!story },
    { label: "Image", value: cover ?? "", shown: "Cover artwork link", ready: !!cover },
    { label: "Links", value: linksText, ready: true },
  ];

  return (
    <BackerShell hasPrice={state === "linked" && typeof tokenUsd === "number"}>
      <Link to={`/backer/${projectId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Backer desk
      </Link>
      <p className="rz-desk-meta mt-4">RhozeOS Launch Helper</p>
      <h1 className="mt-2 font-display text-4xl">Tokenize this project (Optional)</h1>
      <p className="mt-2 text-sm text-muted-foreground">RhozeOS is about people backing each other. Tokenization is an optional extra layer if you want it.</p>
      <p className="mt-2 text-sm text-muted-foreground">{project.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{LAUNCH_RAILS_NOTE}</p>
      {picker && picker.length > 1 && (
        <nav aria-label="Choose a project" className="mt-4 flex flex-wrap gap-2">
          {picker.map((item) => (
            <Link
              key={item.id}
              to={`/launch-helper/${item.id}`}
              aria-current={item.id === projectId ? "true" : undefined}
              className={`rz-room-pill inline-flex max-w-full items-center rounded-full ${item.id === projectId ? "rz-room-pill-on" : ""}`}
            >
              <span className="truncate">{item.title}{item.mine ? " · yours" : ""}</span>
            </Link>
          ))}
        </nav>
      )}

      {!user && (
        <div role="status" className="rz-desk-notice mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/80 px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Eye className="h-4 w-4 shrink-0" /> Preview only. Nothing here changes this project.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => requireAuth(SIGN_IN_PROMPT)}>{SIGN_IN_PROMPT}</Button>
        </div>
      )}

      <section className="rz-desk-section backer-card mt-5">
        <h2 className="text-base font-medium">What tokenizing a project means (and doesn’t do)</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {GUIDE.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted"><Icon className="h-4 w-4" /></span>
              <p className="mt-3 text-sm font-medium">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rz-desk-section backer-card mt-4" aria-label="Launch on Solana">
        <ol className="flex items-center gap-2" aria-label="Steps">
          {STEPS.map(({ icon: Icon, label }, index) => {
            const number = index + 1;
            const active = number === step;
            return (
              <li key={label} className="flex-1">
                <Button
                  type="button"
                  variant={active ? "default" : "ghost"}
                  size="sm"
                  aria-current={active ? "step" : undefined}
                  onClick={() => goTo(number)}
                  className="w-full gap-1.5 px-2"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{number} · {label}</span>
                </Button>
              </li>
            );
          })}
        </ol>

        {step === 1 && (
          <div className="mt-6 space-y-6">
            <h2 className="text-base font-medium">Review &amp; edit the package</h2>
            <Field label="Token name" copy={project.title}>
              <p className="text-lg">{project.title}</p>
            </Field>
            <Field label="Suggested ticker" copy={tickerIssue ? "" : ticker}>
              <Input
                aria-label="Ticker"
                aria-invalid={!!tickerIssue}
                value={ticker}
                maxLength={TICKER_MAX}
                onChange={(event) => setTicker(cleanTickerInput(event.target.value))}
                className="max-w-[12rem] bg-card tabular-nums uppercase"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">{tickerIssue ?? "3–6 letters. Edit it if you like."}</p>
            </Field>
            <Field label="Description / story" copy={story}>
              <Textarea
                aria-label="Description"
                value={story}
                maxLength={DESCRIPTION_MAX}
                rows={4}
                onChange={(event) => setStory(event.target.value.slice(0, DESCRIPTION_MAX))}
                className="bg-card"
              />
              <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">{story.length} / {DESCRIPTION_MAX}</p>
            </Field>
            <Field label="Cover artwork" copy={cover ?? ""}>
              {cover ? (
                <div className="flex flex-wrap items-end gap-3">
                  <img src={cover} alt={`${project.title} cover`} className="rz-desk-media h-32 w-32 rounded-2xl object-cover" />
                  <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 px-3 text-xs">
                    <a href={cover} download target="_blank" rel="noopener noreferrer"><Download className="h-3.5 w-3.5" /> Download</a>
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">This project has no cover image yet. Add one on the project page first.</p>
              )}
            </Field>
            <Field label="Project links" copy={linksText}>
              <ul className="space-y-1 text-sm">
                {links.map((item) => (
                  <li key={item.url} className="break-all text-muted-foreground">{item.url}</li>
                ))}
              </ul>
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="mt-6">
            <h2 className="text-base font-medium">Launch on Solana</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your details are ready. Copy anything the launch page doesn’t fill in for you.</p>
            <ul className="mt-4 divide-y divide-border">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-3 py-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.ready ? "bg-brand-mint/30" : "bg-muted"}`}>
                    {item.ready && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.ready ? ("shown" in item ? item.shown : item.value) : "Missing"}</span>
                  </span>
                  <CopyButton value={item.ready ? item.value : ""} label={item.label} />
                </li>
              ))}
            </ul>
            {tickerIssue ? (
              <Button type="button" className="mt-5 w-full" disabled>Launch on Solana</Button>
            ) : (
              <Button asChild className="mt-5 w-full gap-2">
                <a href={outbound} target="_blank" rel="noopener noreferrer">Launch on Solana <ExternalLink className="h-4 w-4" /></a>
              </Button>
            )}
            <p className="mt-2 text-center text-xs text-muted-foreground">Opens in a new tab. You launch with your own wallet there, then come back for step 3.</p>
          </div>
        )}

        {step === 3 && (
          <div className="mt-6">
            <h2 className="text-base font-medium">Paste your mint to link &amp; activate live pricing</h2>

            <div className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm" role="status">
              {state === "guest" && <p className="text-muted-foreground">Preview only. {SIGN_IN_PROMPT}.</p>}
              {state === "not-launched" && <p className="text-muted-foreground">This project isn’t tokenized yet.</p>}
              {mint && (
                <>
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-mint/30 px-2.5 py-0.5 text-xs"><Check className="h-3 w-3" /> Tokenized</span>
                    {project.linked_token_ticker ? `$${project.linked_token_ticker}` : "Token linked"}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <p className="min-w-0 flex-1 break-all text-xs tabular-nums text-muted-foreground">{mint}</p>
                    <CopyButton value={mint} label="mint address" />
                  </div>
                  <div className="mt-3 border-t border-border pt-3">
                    {!user ? (
                      <p className="text-muted-foreground">Sign in to see live pricing for this token.</p>
                    ) : isBusy(priceQuery) ? (
                      <Block className="h-5 w-40" />
                    ) : priceQuery.error ? (
                      <BackerNotice message={plainError(priceQuery.error, "Live pricing couldn’t load.")} onRetry={() => { void priceQuery.refetch(); }} retrying={priceQuery.isFetching} />
                    ) : state === "linked" && typeof tokenUsd === "number" ? (
                      <>
                        <p className="text-lg tabular-nums">{usd(tokenUsd)} <span className="text-xs text-muted-foreground">USD per token</span></p>
                        <CoinGeckoCredit className="mt-1" />
                      </>
                    ) : (
                      <p className="text-muted-foreground">Pricing pending. CoinGecko may not list a brand-new token right away, so no price is shown until it does.</p>
                    )}
                  </div>
                </>
              )}
            </div>

            <form onSubmit={submitMint} className="mt-4" noValidate>
              <label htmlFor="launch-mint" className="rz-desk-meta">Mint address</label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <Input
                  id="launch-mint"
                  value={mintDraft}
                  onChange={(event) => { setMintDraft(event.target.value); setMintError(""); }}
                  placeholder="Solana mint address"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={!!mintError}
                  disabled={!!user && !isOwner}
                  className="bg-card text-xs tabular-nums"
                />
                <Button type="submit" className="shrink-0" disabled={link.isPending || (!!user && !isOwner)}>
                  {mint ? "Update link" : "Link & activate"}
                </Button>
              </div>
              {mintError && <p role="alert" className="mt-2 text-sm text-destructive">{mintError}</p>}
              {link.error && <BackerNotice className="mt-3" message={plainError(link.error, "The token couldn’t be linked. Try again.")} />}
              {link.isSuccess && !link.isPending && <p role="status" className="mt-2 text-sm text-muted-foreground">Linked. Live pricing is on for this project.</p>}
              {!user && <p className="mt-2 text-xs text-muted-foreground">{SIGN_IN_PROMPT}. Linking is for the project’s owner.</p>}
              {!!user && !isOwner && <p className="mt-2 text-xs text-muted-foreground">Only this project’s owner can link a token.</p>}
            </form>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
          <Button type="button" variant="ghost" size="sm" disabled={step === 1} onClick={() => goTo(step - 1)} className="gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Button>
          {step < 3 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => goTo(step + 1)} className="gap-1.5">
              Next <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm"><Link to={`/backer/${projectId}`}>Open Backer desk</Link></Button>
          )}
        </div>
      </section>
    </BackerShell>
  );
};

/** /launch-helper with no project: pick one. Guests start on the first public project. */
const LaunchPicker = () => {
  const { user } = useAuth();
  const listQuery = useQuery({
    queryKey: ["launch-projects", user?.id ?? "guest"],
    queryFn: async () => {
      const base = supabase.from("projects").select("id, title, user_id, is_public, cover_image_url").order("created_at", { ascending: false }).limit(24);
      const { data, error } = await (user ? base.or(`is_public.eq.true,user_id.eq.${user.id}`) : base.eq("is_public", true));
      if (error) throw error;
      const rows = data ?? [];
      // The signed-in user's own projects first, then projects with real cover art.
      const rank = (row: (typeof rows)[number]) => (user && row.user_id === user.id ? 0 : /^https:/i.test(row.cover_image_url ?? "") ? 1 : 2);
      return [...rows].sort((a, b) => rank(a) - rank(b));
    },
  });

  useEffect(() => { document.title = "RhozeOS Launch Helper"; }, []);

  if (isBusy(listQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (listQuery.error) return <BackerShell><BackerNotice message={plainError(listQuery.error, "Projects couldn’t load.")} onRetry={() => { void listQuery.refetch(); }} retrying={listQuery.isFetching} /></BackerShell>;

  const projects = listQuery.data ?? [];
  if (projects.length === 0) {
    return (
      <BackerShell>
        <p className="rz-desk-meta">RhozeOS Launch Helper</p>
        <h1 className="mt-2 font-display text-4xl">Tokenize this project (Optional)</h1>
        <p className="mt-2 text-sm text-muted-foreground">RhozeOS is about people backing each other. Tokenization is an optional extra layer if you want it.</p>
        <div className="rz-desk-empty mt-6 rounded-3xl border border-border/80 bg-card/90 px-6 py-10 text-center">
          <p className="text-base text-muted-foreground">No public projects yet.</p>
          <Button asChild className="mt-5"><Link to="/pitch">Open the Pitch Room</Link></Button>
        </div>
      </BackerShell>
    );
  }
  const picker = projects.map((item) => ({ id: item.id, title: item.title, mine: !!user && item.user_id === user.id }));
  return <LaunchHelper key={projects[0].id} projectId={projects[0].id} picker={picker} />;
};

const LaunchHelperPage = () => {
  const { projectId } = useParams();
  if (!projectId) return <LaunchPicker />;
  if (!isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  return <LaunchHelper key={projectId} projectId={projectId} />;
};

export default LaunchHelperPage;
