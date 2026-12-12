/**
 * One public page per studio project in RhozeOS.
 * Rhozeland itself is the studio, not a pitch.
 */
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { TokenChart, TokenMetrics } from "@/components/projects/TokenChart";
import { showcaseProject, usd } from "@/lib/rhozeland-projects";

const CopyMint = ({ mint }: { mint: string }) => (
  <button
    type="button"
    className="inline-flex min-h-11 items-center rounded-full border border-white/70 bg-white/60 px-4 text-sm backdrop-blur"
    onClick={() => navigator.clipboard.writeText(mint)}
  >
    Copy mint
  </button>
);

const StudioNote = () => (
  <article className="rhoze-stage relative overflow-hidden rounded-[2rem] px-5 py-10 sm:px-8">
    <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
    <div className="relative max-w-2xl">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">Part 1</p>
      <h1 className="mt-2 text-4xl font-medium tracking-tight">Rhozeland is the studio.</h1>
      <p className="mt-3 text-base font-light leading-relaxed text-[#231F20]/75">
        The portfolio and the studio live at rhozeland.com. RhozeOS is Part 2, the project OS for creators and brands in Toronto.
        The loyalty coin is not a pitch on this board.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href="https://www.rhozeland.com" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">Visit the studio</a>
        <Link to="/home" className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-sm font-medium text-[#231F20]">Back to RhozeOS</Link>
      </div>
    </div>
  </article>
);

const ProjectShowcasePage = () => {
  const { slug } = useParams();
  if (slug === "rhoze") return <StudioNote />;
  const project = showcaseProject(slug);

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-medium tracking-tight">That project is not in RhozeOS.</h1>
        <Link to="/home" className="mt-4 inline-flex min-h-11 items-center underline">Back home</Link>
      </div>
    );
  }

  return (
    <article className="rhoze-stage relative -mx-4 overflow-hidden px-4 py-6 text-[#231F20] md:-mx-8 md:px-8">
      <div className="rhoze-spectral pointer-events-none absolute inset-0 opacity-70" aria-hidden />
      <div className="relative mx-auto max-w-5xl">
        <Link to="/home" className="inline-flex min-h-11 items-center gap-1 text-sm text-[#231F20]/70">
          <ArrowLeft className="h-4 w-4" /> RhozeOS
        </Link>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">{project.place}</p>
        <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-6xl">{project.name}</h1>
        <p className="mt-3 max-w-2xl text-base font-light leading-relaxed">{project.oneLiner}</p>
        <div className="mt-4">
          <span className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-xs font-medium">Solana · DevNet Pre-Audit</span>
        </div>

        {project.image && (
          <div className="relative mt-8">
            <div aria-hidden className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] opacity-80 blur-2xl" style={{ background: "radial-gradient(circle at 20% 20%, #F24CAE, transparent 60%), radial-gradient(circle at 80% 80%, #7CD5F0, transparent 55%)" }} />
            <img src={project.image} alt="" className="aspect-video w-full rounded-[1.7rem] object-cover shadow-[0_30px_80px_-40px_rgba(35,31,32,.7)]" />
          </div>
        )}
        {project.imageNote && <p className="mt-3 max-w-2xl text-sm font-light text-[#231F20]/65">{project.imageNote}</p>}

        {project.gallery.length > 1 && (
          <ul className="mt-5 flex gap-3 overflow-x-auto pb-2" aria-label="Project images">
            {project.gallery.map((still) => (
              <li key={still.src} className="w-56 shrink-0">
                <img src={still.src} alt={still.caption} className="aspect-[4/5] w-full rounded-2xl object-cover shadow-[0_18px_40px_-28px_rgba(35,31,32,.8)]" />
                <p className="mt-2 text-xs font-light text-[#231F20]/70">{still.caption}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <section className="rounded-[1.6rem] rz-liquid p-5">
            <h2 className="text-lg font-medium">Traditional backing</h2>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
              Back the work in ordinary money. Open the pitch, read the goal, and support the project.
            </p>
            <Link to="/pitch" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">
              Open the pitch
            </Link>
          </section>
          <section className="rounded-[1.6rem] rz-liquid p-5">
            <h2 className="text-lg font-medium">Optional Solana proof</h2>
            {project.hasToken ? (
              <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
                A mainnet mint already exists. Market cap {usd(project.marketCapUsd)}. Peak {usd(project.peakMarketCapUsd)}. 24h volume {usd(project.volume24hUsd)}.
                Backing inside RhozeOS stays on DevNet, pre-audit.
              </p>
            ) : (
              <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
                No mint is published for this release. The pitch stands on its own.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {project.solscan && (
                <a className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-sm font-medium" href={project.solscan} target="_blank" rel="noreferrer">
                  Solscan <ArrowUpRight className="ml-1 h-4 w-4" />
                </a>
              )}
              {project.gecko && (
                <a className="inline-flex min-h-11 items-center rounded-full border border-[#231F20]/15 bg-white/50 px-4 text-sm" href={project.gecko} target="_blank" rel="noreferrer">
                  GeckoTerminal <ArrowUpRight className="ml-1 h-4 w-4" />
                </a>
              )}
            </div>
          </section>
        </div>

        {project.hasToken && (
          <div className="mt-6">
            <h2 className="mb-3 text-lg font-medium">Mainnet snapshot</h2>
            <TokenChart project={project} />
            <TokenMetrics project={project} />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {project.mint && <CopyMint mint={project.mint} />}
            </div>
            {project.mint && <p className="mt-3 break-all text-xs text-[#231F20]/60">{project.mint}</p>}
          </div>
        )}

        {project.releases.length > 0 && (
          <section className="mt-8">
            <h2 className="text-lg font-medium">Catalog</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {project.releases.map((release) => (
                <li key={release.title} className="overflow-hidden rounded-[1.4rem] rz-liquid">
                  {release.image && <img src={release.image} alt="" className="aspect-[4/3] w-full object-cover" />}
                  <div className="p-4">
                    <p className="font-medium">{release.title}</p>
                    {release.detail && <p className="mt-1 text-sm font-light text-[#231F20]/70">{release.detail}</p>}
                    {release.href && (
                      <a className="mt-2 inline-flex min-h-11 items-center text-sm underline" href={release.href} target="_blank" rel="noreferrer">
                        Open release
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {project.facts.length > 0 && (
          <ul className="mt-8 space-y-2 text-sm font-light text-[#231F20]/70">
            {project.facts.map((fact) => <li key={fact}>{fact}</li>)}
          </ul>
        )}
      </div>
    </article>
  );
};

export default ProjectShowcasePage;
