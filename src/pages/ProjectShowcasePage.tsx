/**
 * One public page per verified Rhozeland project.
 * Tokenized projects get the snapshot chart. Releases stay pitch-ready
 * with no invented token numbers.
 */
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TokenChart, TokenMetrics } from "@/components/projects/TokenChart";
import { showcaseProject, usd } from "@/lib/rhozeland-projects";

const CopyMint = ({ mint }: { mint: string }) => (
  <button
    type="button"
    className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm"
    onClick={() => navigator.clipboard.writeText(mint)}
  >
    Copy mint
  </button>
);

const ProjectShowcasePage = () => {
  const { slug } = useParams();
  const project = showcaseProject(slug);

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl">That project is not in the verified set.</h1>
        <Link to="/home" className="mt-4 inline-flex min-h-11 items-center underline">Back home</Link>
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-5xl text-[#231F20]">
      <Link to="/home" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>
      <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{project.badge}</p>
      <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-5xl">
        {project.name}{project.symbol ? ` ${project.symbol}` : ""}
      </h1>
      <p className="mt-3 max-w-2xl text-base font-light leading-relaxed">{project.oneLiner}</p>

      {project.image && (
        <img src={project.image} alt="" className="mt-6 aspect-video w-full rounded-3xl object-cover" />
      )}

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-border bg-white/80 p-5">
          <h2 className="text-lg font-medium">Traditional backing</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Back the work in ordinary money. Open the pitch, read the goal, and support the project.
          </p>
          <Link to="/pitch" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#231F20] px-4 text-sm text-white">
            Open the pitch
            <span className="rounded-full bg-[#FAE704] px-2 py-0.5 text-[10px] font-medium text-[#231F20]">DevNet · Pre-Audit</span>
          </Link>
        </section>
        <section className="rounded-3xl border border-border bg-white/80 p-5">
          <h2 className="text-lg font-medium">Optional Solana tokenization</h2>
          {project.hasToken ? (
            <p className="mt-2 text-sm text-muted-foreground">
              This project already has a Solana mint. Market cap {usd(project.marketCapUsd)}. Peak {usd(project.peakMarketCapUsd)}.
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No mint is published for this release. Token metrics stay empty until one is linked.
            </p>
          )}
          <Link to="/launch-helper" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm">
            Optional launch helper
            <span className="rounded-full bg-[#FAE704] px-2 py-0.5 text-[10px] font-medium text-[#231F20]">DevNet · Pre-Audit</span>
          </Link>
        </section>
      </div>

      {project.hasToken && (
        <div className="mt-6">
          <h2 className="mb-3 text-lg font-medium">Mainnet proof</h2>
          <TokenChart project={project} />
          <TokenMetrics project={project} />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {project.mint && <CopyMint mint={project.mint} />}
            {project.solscan && (
              <a className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm" href={project.solscan} target="_blank" rel="noreferrer">
                Solscan
              </a>
            )}
            {project.gecko && (
              <a className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm" href={project.gecko} target="_blank" rel="noreferrer">
                GeckoTerminal
              </a>
            )}
          </div>
          {project.mint && <p className="mt-3 break-all text-xs tabular-nums text-muted-foreground">{project.mint}</p>}
        </div>
      )}

      {project.releases.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-medium">Releases</h2>
          <ul className="mt-3 space-y-3">
            {project.releases.map((release) => (
              <li key={release.title} className="rounded-2xl border border-border bg-white/70 p-4">
                <p className="font-medium">{release.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{release.detail}</p>
                {release.href && (
                  <a className="mt-2 inline-flex min-h-11 items-center text-sm underline" href={release.href} target="_blank" rel="noreferrer">
                    Open release
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-3xl border border-border bg-[#F4F6F7] p-5">
        <h2 className="text-lg font-medium">Attention to chart</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Pitch traction, Flow clips, and curation drops on this project are how people find the work.
          Traditional backers and token holders read the same story. The chart only moves when a real trade prints.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/pitch" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm">Pitch</Link>
          <Link to="/home" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm">Flow on Home</Link>
          <Link to="/smartboards" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm">SmartBoards</Link>
        </div>
      </section>

      {project.facts.length > 0 && (
        <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
          {project.facts.map((fact) => <li key={fact}>{fact}</li>)}
        </ul>
      )}

      <section className="mt-8 rounded-3xl border border-border p-5">
        <h2 className="text-lg font-medium">Project workspace</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Moodboards, clips, milestones, and drops live with the project.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/smartboards" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">Open SmartBoards</Link>
          <Link to="/launch-helper" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">Launch helper</Link>
        </div>
      </section>
    </article>
  );
};

export default ProjectShowcasePage;
