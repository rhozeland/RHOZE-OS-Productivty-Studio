/**
 * /handoff receives a Distribute link from rhozeland.com.
 * The person reviews the project, fills the RhozeOS-only fields, and publishes it here.
 * ?demo=1 walks the same screen with sample data and writes nothing.
 */
import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RhozelandConnectedCard } from "@/components/handoff/RhozelandConnectedCard";
import { ProjectReview } from "@/components/handoff/ProjectReview";
import { handoffErrorCopy } from "@/lib/handoff-demo";
import type { HandoffCallError } from "@/lib/handoff-client";
import { useHandoffSession, type TierDraft } from "@/hooks/useHandoffSession";

const emptyTier = (): TierDraft => ({ name: "", priceCad: "", perks: "" });

const HandoffPage = () => {
  const session = useHandoffSession();
  return <HandoffScreen session={session} />;
};

type HandoffSession = ReturnType<typeof useHandoffSession>;

function showLoading(session: HandoffSession) {
  if (session.bundle) return false;
  if (session.phase === "loading") return true;
  if (session.authLoading) return true;
  return session.savedLoading;
}

function HandoffScreen({ session }: { session: HandoffSession }) {
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <HandoffIntro />
      <DemoNote demo={session.demo} />
      <LoadingNote session={session} />
      <ErrorNote session={session} />
      <ReviewNote session={session} />
    </div>
  );
}

function HandoffIntro() {
  return (
    <header>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Distribute</p>
      <h1 className="mt-1 font-display text-4xl text-foreground">Bring it onto rhozeland.app</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        The project, people, and files came from rhozeland.com. Add the funding goal, deadline,
        and reward tiers, then publish.
      </p>
    </header>
  );
}

function DemoNote({ demo }: { demo: boolean }) {
  if (!demo) return null;
  return (
    <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
      Preview mode. This is a sample project, profile, and rewards balance. Publishing stays on this page.
    </p>
  );
}

function LoadingNote({ session }: { session: HandoffSession }) {
  if (!showLoading(session)) return null;
  return <StatusCard icon={<Loader2 className="h-5 w-5 animate-spin" />} title="Opening the project" body="Checking the link and matching your email." />;
}

function ErrorNote({ session }: { session: HandoffSession }) {
  if (session.phase !== "error") return null;
  if (!session.callError) return null;
  return <ErrorPanel error={session.callError} signInHref={session.signInHref} />;
}

function ReviewNote({ session }: { session: HandoffSession }) {
  if (!session.bundle) return null;
  if (session.phase !== "review") return null;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <ProjectReview snapshot={session.bundle.snapshot} />
      <div className="space-y-4">
        <RhozelandConnectedCard forceDemo={session.demo} />
        <PublishOrDone session={session} />
      </div>
    </div>
  );
}

function PublishOrDone({ session }: { session: HandoffSession }) {
  if (session.publishedPath) return <PublishedCard path={session.publishedPath} demo={session.demo} />;
  return (
    <PublishForm
      goalCad={session.goalCad}
      deadline={session.deadline}
      backersGet={session.backersGet}
      tiers={session.tiers}
      tokenize={session.tokenize}
      coinMint={session.coinMint}
      ticker={session.ticker}
      publishing={session.publishing}
      onGoal={session.setGoalCad}
      onDeadline={session.setDeadline}
      onBackers={session.setBackersGet}
      onTiers={session.setTiers}
      onTokenize={session.setTokenize}
      onMint={session.setCoinMint}
      onTicker={session.setTicker}
      onSubmit={session.onPublish}
    />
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

export default HandoffPage;
