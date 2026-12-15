/**
 * One public page per Rhozeland project in RhozeOS.
 * Rhozeland is the Toronto creative house, not a pitch.
 */
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TokenChart, TokenMetrics } from "@/components/projects/TokenChart";
import { showcaseProject } from "@/lib/rhozeland-projects";

const StudioNote = () => (
  <article className="rhoze-stage relative overflow-hidden rounded-[2rem] px-5 py-10 sm:px-8">
    <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
    <div className="relative max-w-2xl">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">Part 1</p>
      <h1 className="mt-2 text-4xl font-medium tracking-tight">Rhozeland is a Toronto creative house.</h1>
      <p className="mt-3 text-base font-light leading-relaxed text-[#231F20]/75">
        The portfolio and the creative house live at rhozeland.com. RhozeOS is Part 2, the project OS for creators and brands in Toronto.
        The loyalty coin is not a pitch on this board.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href="https://www.rhozeland.com" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">Visit the creative house</a>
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

        <section className="mt-8 rounded-[1.6rem] rz-liquid p-5">
          <h2 className="text-lg font-medium">Back this work</h2>
          <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
            Open the pitch and read the goal in Canadian dollars.
          </p>
          <Link to="/pitch" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">
            Open the pitch
          </Link>
        </section>

        {project.hasToken && project.id !== "server-incognito" && (
          <details className="mt-10 max-w-3xl">
            <summary className="cursor-pointer text-xs text-[#231F20]/55">Proof</summary>
            <p className="mt-3 text-xs font-light text-[#231F20]/60">On-chain proof</p>
            <div className="mt-4">
              <TokenChart project={project} />
              <TokenMetrics project={project} />
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {project.solscan && <a className="underline" href={project.solscan} target="_blank" rel="noreferrer">Open the record</a>}
              {project.gecko && <a className="underline" href={project.gecko} target="_blank" rel="noreferrer">Pool</a>}
            </div>
            {project.mint && <p className="mt-2 break-all text-[11px] text-[#231F20]/45">{project.mint}</p>}
          </details>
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
          <section className="mt-8">
            {project.id === "server-incognito" && <h2 className="text-lg font-medium">Proof</h2>}
            <ul className="mt-3 space-y-2 text-sm font-light text-[#231F20]/70">
              {project.facts.map((fact) => <li key={fact}>{fact}</li>)}
            </ul>
            {/* On-chain stays a quiet link. It is not the story of the work. */}
            {project.id === "server-incognito" && project.solscan && (
              <a className="mt-4 inline-flex text-xs text-[#231F20]/45 underline" href={project.solscan} target="_blank" rel="noreferrer">On-chain record</a>
            )}
          </section>
        )}
      </div>
    </article>
  );
};

export default ProjectShowcasePage;
