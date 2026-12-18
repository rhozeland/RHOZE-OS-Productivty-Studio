/**
 * /handoff receives a Distribute link from rhozeland.com.
 * The person reviews the project, fills the RhozeOS-only fields, and publishes it here.
 * ?demo=1 walks the same screen with sample data and writes nothing.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { RhozelandConnectedCard } from "@/components/handoff/RhozelandConnectedCard";
import { DEMO_SNAPSHOT, handoffErrorCopy } from "@/lib/handoff-demo";
import {
  isHandoffCallError,
  loadHandoffImport,
  publishHandoff,
  receiveHandoffToken,
  type HandoffBundle,
  type HandoffCallError,
} from "@/lib/handoff-client";
import { validatePublish } from "@/lib/handoff-contract";
import type { NormalizedHandoff } from "@/lib/handoff-contract";

type TierDraft = { name: string; priceCad: string; perks: string };

const emptyTier = (): TierDraft => ({ name: "", priceCad: "", perks: "" });

const HandoffPage = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const demo = params.get("demo") === "1";
  const token = params.get("token") || "";
  const importId = params.get("import") || "";

  const [phase, setPhase] = useState<"loading" | "review" | "error">(demo || importId ? "loading" : token ? "loading" : "error");
  const [callError, setCallError] = useState<HandoffCallError | null>(token || demo || importId ? null : { code: "missing" });
  const [bundle, setBundle] = useState<HandoffBundle | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedPath, setPublishedPath] = useState<string | null>(null);

  const [goalCad, setGoalCad] = useState("");
  const [deadline, setDeadline] = useState("");
  const [backersGet, setBackersGet] = useState("");
  const [tiers, setTiers] = useState<TierDraft[]>([emptyTier()]);
  const [tokenize, setTokenize] = useState(false);
  const [coinMint, setCoinMint] = useState("");
  const [ticker, setTicker] = useState("");
  // Seed the form once per import so a refetch doesn't wipe what the person typed.
  const seededImport = useRef<string | null>(null);

  const saved = useQuery({
    queryKey: ["handoff-import", importId],
    enabled: !demo && !!importId && !!user,
    queryFn: () => loadHandoffImport(importId),
  });

  useEffect(() => {
    if (demo) {
      setBundle({
        importId: "demo",
        projectId: null,
        status: "ready",
        pitchUrl: null,
        snapshot: DEMO_SNAPSHOT,
      });
      setPhase("review");
      return;
    }
    if (authLoading) return;
    if (!token && !importId) {
      setCallError({ code: "missing" });
      setPhase("error");
      return;
    }
    if (!user) {
      setPhase("error");
      setCallError({ code: "sign_in_required" });
      return;
    }
    if (!token || importId) return;

    let cancelled = false;
    setPhase("loading");
    receiveHandoffToken(token)
      .then((result) => {
        if (cancelled) return;
        navigate(`/handoff?import=${result.importId}`, { replace: true });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCallError(isHandoffCallError(error) ? error : { code: "import_failed" });
        setPhase("error");
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, demo, importId, navigate, token, user]);

  useEffect(() => {
    if (!importId || demo) return;
    if (saved.isError) {
      setCallError({ code: "import_failed" });
      setPhase("error");
      return;
    }
    if (saved.isSuccess && !saved.data) {
      setCallError({ code: "missing" });
      setPhase("error");
      return;
    }
    if (!saved.data) return;
    setBundle(saved.data);
    setPublishedPath(saved.data.status === "published" ? `/pitch/${saved.data.projectId}` : null);
    setPhase("review");
  }, [demo, importId, saved.data, saved.isError, saved.isSuccess]);

  useEffect(() => {
    if (!bundle || seededImport.current === bundle.importId) return;
    seededImport.current = bundle.importId;
    const pitch = bundle.snapshot.pitch;
    setGoalCad(pitch.goal_cad != null ? String(pitch.goal_cad) : "");
    setDeadline(pitch.deadline_at ? pitch.deadline_at.slice(0, 10) : "");
    setBackersGet(pitch.backers_get || "");
  }, [bundle]);

  const signInHref = `/auth?redirect=${encodeURIComponent(token ? `/handoff?token=${token}` : "/handoff?demo=1")}`;

  const onPublish = async () => {
    const parsed = validatePublish({
      goalCad,
      deadline,
      backersGet,
      tiers,
      tokenize,
      coinMint,
      ticker,
    });
    if (parsed.ok === false) {
      toast.error(parsed.message);
      return;
    }
    if (demo) {
      setPublishedPath("/handoff?demo=1");
      toast.success("Preview published on this screen. Nothing was saved.");
      return;
    }
    if (!bundle?.importId) return;
    setPublishing(true);
    try {
      const result = await publishHandoff(bundle.importId, parsed.value);
      setPublishedPath(result.pitchPath);
      await queryClient.invalidateQueries({ queryKey: ["handoff-import", bundle.importId] });
      await queryClient.invalidateQueries({ queryKey: ["rhozeland-link"] });
      toast.success("Project is live on rhozeland.app");
    } catch (error) {
      const code = isHandoffCallError(error) ? error : { code: "publish_failed" };
      toast.error(code.message || handoffErrorCopy(code.code).body);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Distribute</p>
        <h1 className="mt-1 font-display text-4xl text-foreground">Bring it onto rhozeland.app</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          The project, people, and files came from rhozeland.com. Add the funding goal, deadline,
          and reward tiers, then publish.
        </p>
      </header>

      {demo && (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
          Preview mode. This is a sample project, profile, and rewards balance. Publishing stays on this page.
        </p>
      )}

      {(phase === "loading" || authLoading || saved.isLoading) && !bundle && (
        <StatusCard icon={<Loader2 className="h-5 w-5 animate-spin" />} title="Opening the project" body="Checking the link and matching your email." />
      )}

      {phase === "error" && callError && (
        <ErrorPanel error={callError} signInHref={signInHref} />
      )}

      {bundle && phase === "review" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <ProjectReview snapshot={bundle.snapshot} />
          <div className="space-y-4">
            <RhozelandConnectedCard forceDemo={demo} />
            {publishedPath ? (
              <PublishedCard path={publishedPath} demo={demo} />
            ) : (
              <PublishForm
                goalCad={goalCad}
                deadline={deadline}
                backersGet={backersGet}
                tiers={tiers}
                tokenize={tokenize}
                coinMint={coinMint}
                ticker={ticker}
                publishing={publishing}
                onGoal={setGoalCad}
                onDeadline={setDeadline}
                onBackers={setBackersGet}
                onTiers={setTiers}
                onTokenize={setTokenize}
                onMint={setCoinMint}
                onTicker={setTicker}
                onSubmit={onPublish}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

function ProjectReview({ snapshot }: { snapshot: NormalizedHandoff }) {
  const project = snapshot.project;
  return (
    <article className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
      {project.cover_url ? (
        <img
          src={project.cover_url}
          alt=""
          className="aspect-[16/9] w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <div className="aspect-[16/9] w-full bg-gradient-to-br from-violet-500/30 via-sky-500/20 to-amber-400/20" />
      )}
      <div className="space-y-5 p-5">
        <div>
          <h2 className="font-display text-3xl text-foreground">{project.title}</h2>
          {project.creator_name && <p className="mt-1 text-sm text-muted-foreground">{project.creator_name}</p>}
          {project.summary && <p className="mt-3 text-sm leading-relaxed text-foreground/80">{project.summary}</p>}
          {project.categories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {project.categories.map((category) => (
                <span key={category} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                  {category}
                </span>
              ))}
            </div>
          )}
        </div>

        {snapshot.roadmap.length > 0 && (
          <Section title="Roadmap">
            <ol className="space-y-2">
              {snapshot.roadmap.map((item) => (
                <li key={item.title} className="rounded-2xl bg-muted/40 px-3 py-2">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.deliverable}
                    {item.due_on ? ` · ${item.due_on}` : ""}
                    {item.status ? ` · ${item.status}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {snapshot.team.length > 0 && (
          <Section title="Team">
            <ul className="space-y-1 text-sm">
              {snapshot.team.map((person) => (
                <li key={`${person.name}-${person.role}`} className="flex justify-between gap-3">
                  <span>{person.name}</span>
                  <span className="text-muted-foreground">{person.role}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {snapshot.files.length > 0 && (
          <Section title="Files">
            <ul className="space-y-1 text-sm">
              {snapshot.files.map((file) => (
                <li key={file.id || file.name}>
                  {/^https:\/\//i.test(file.url) ? (
                    <a href={file.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">
                      {file.name}
                    </a>
                  ) : (
                    <span>{file.name}</span>
                  )}
                  {file.kind && <span className="text-muted-foreground"> · {file.kind}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {snapshot.payments.length > 0 && (
          <Section title="Payments · only you can see these">
            <ul className="space-y-1 text-sm text-muted-foreground">
              {snapshot.payments.map((payment) => (
                <li key={`${payment.label}-${payment.paid_at}`}>
                  {payment.label} · {payment.status} · ${(payment.amount_cents / 100).toFixed(2)}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </article>
  );
}

function PublishForm(props: {
  goalCad: string;
  deadline: string;
  backersGet: string;
  tiers: TierDraft[];
  tokenize: boolean;
  coinMint: string;
  ticker: string;
  publishing: boolean;
  onGoal: (value: string) => void;
  onDeadline: (value: string) => void;
  onBackers: (value: string) => void;
  onTiers: (tiers: TierDraft[]) => void;
  onTokenize: (value: boolean) => void;
  onMint: (value: string) => void;
  onTicker: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="space-y-4 rounded-3xl border border-border/70 bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <div>
        <h2 className="font-display text-2xl">Finish the pitch</h2>
        <p className="mt-1 text-sm text-muted-foreground">These details live on rhozeland.app.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="goal">Funding goal (CAD)</Label>
        <Input id="goal" inputMode="decimal" value={props.goalCad} onChange={(event) => props.onGoal(event.target.value)} placeholder="10000" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="deadline">Deadline</Label>
        <Input id="deadline" type="date" value={props.deadline} onChange={(event) => props.onDeadline(event.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="backers">What backers get</Label>
        <Textarea id="backers" value={props.backersGet} onChange={(event) => props.onBackers(event.target.value)} />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Reward tiers</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => props.onTiers([...props.tiers, emptyTier()])}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add tier
          </Button>
        </div>
        {props.tiers.map((tier, index) => (
          <div key={index} className="space-y-2 rounded-2xl border border-border/70 p-3">
            <div className="flex gap-2">
              <Input
                value={tier.name}
                placeholder="Tier name"
                onChange={(event) => {
                  const next = [...props.tiers];
                  next[index] = { ...tier, name: event.target.value };
                  props.onTiers(next);
                }}
              />
              <Input
                value={tier.priceCad}
                inputMode="decimal"
                placeholder="CAD"
                className="w-28"
                onChange={(event) => {
                  const next = [...props.tiers];
                  next[index] = { ...tier, priceCad: event.target.value };
                  props.onTiers(next);
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove tier"
                onClick={() => props.onTiers(props.tiers.filter((_, item) => item !== index))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Input
              value={tier.perks}
              placeholder="Perks"
              onChange={(event) => {
                const next = [...props.tiers];
                next[index] = { ...tier, perks: event.target.value };
                props.onTiers(next);
              }}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 px-3 py-3">
        <div>
          <p className="text-sm font-medium">Tokenize</p>
          <p className="text-xs text-muted-foreground">Optional. Paste a mint if you already have one. This does not launch a coin.</p>
        </div>
        <Switch checked={props.tokenize} onCheckedChange={props.onTokenize} />
      </div>
      {props.tokenize && (
        <div className="space-y-2">
          <Input value={props.coinMint} onChange={(event) => props.onMint(event.target.value)} placeholder="Solana mint (optional)" className="font-mono text-xs" />
          <Input value={props.ticker} onChange={(event) => props.onTicker(event.target.value)} placeholder="Ticker" />
        </div>
      )}

      <Button type="submit" className="w-full" disabled={props.publishing}>
        {props.publishing ? "Publishing…" : "Publish on rhozeland.app"}
      </Button>
    </form>
  );
}

function PublishedCard({ path, demo }: { path: string; demo: boolean }) {
  return (
    <section className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-5">
      <p className="inline-flex items-center gap-2 font-display text-2xl">
        <CheckCircle2 className="h-5 w-5" />
        {demo ? "Preview looks ready" : "Published"}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        {demo
          ? "On the live site this becomes a public pitch. This preview did not write a project."
          : "The pitch is public. Backers can open it from the link below."}
      </p>
      {demo ? (
        <p className="mt-3 text-sm font-medium">rhozeland.app/pitch/…</p>
      ) : (
        <Button asChild className="mt-4">
          <Link to={path}>Open the pitch</Link>
        </Button>
      )}
    </section>
  );
}

function ErrorPanel({ error, signInHref }: { error: HandoffCallError; signInHref: string }) {
  const copy = error.code === "missing"
    ? {
        title: "No project link yet",
        body: "Open this page from the Distribute button, or use the preview to see the full flow.",
      }
    : error.code === "sign_in_required"
      ? {
          title: "Sign in with your rhozeland.com email",
          body: "We match the two accounts by the verified email on the link. Sign in, and we'll bring the project back to this page.",
        }
      : handoffErrorCopy(error.code, error.maskedEmail);

  return (
    <StatusCard
      title={copy.title}
      body={copy.body}
      action={
        <div className="flex flex-wrap gap-2">
          {(error.code === "sign_in_required" || error.code === "email_mismatch" || error.code === "email_unverified") && (
            <Button asChild>
              <Link to={signInHref}>Sign in</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to="/handoff?demo=1">Open the preview</Link>
          </Button>
        </div>
      }
    />
  );
}

function StatusCard({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-6">
      <h2 className="flex items-center gap-2 font-display text-2xl">
        {icon}
        {title}
      </h2>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export default HandoffPage;
