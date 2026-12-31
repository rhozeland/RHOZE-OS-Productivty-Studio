/**
 * One public page per Rhozeland project in RhozeOS.
 * Rhozeland is the Toronto content house, not a pitch.
 */
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { TokenChart, TokenMetrics } from "@/components/projects/TokenChart";
import { showcaseProject } from "@/lib/rhozeland-projects";
import { PRODUCT_NAME } from "@/lib/product-name";
import { CoverFill } from "@/components/media/CoverFill";
import { coverSlot } from "@/lib/cover-fill";

const StudioNote = () => (
  <article className="rhoze-stage relative overflow-hidden rounded-[2rem] px-5 py-10 sm:px-8">
    <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
    <div className="relative max-w-2xl">
      <h1 className="mt-2 text-4xl font-medium tracking-tight">Rhozeland is a Toronto content house.</h1>
      <p className="mt-3 text-base font-light leading-relaxed text-[#231F20]/75">
        The portfolio lives at rhozeland.com. {PRODUCT_NAME} is where fans and brands back artists in Toronto.
        The loyalty coin is not a pitch on this board.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href="https://www.rhozeland.com" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">Visit rhozeland.com</a>
        <Link to="/home" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white">Back to Home</Link>
      </div>
    </div>
  </article>
);

/** Face-safe crop so a filled frame does not cut the person out. */
function showcaseFocus(src: string): string {
  if (/holy-water/.test(src)) return "object-[32%_40%]";
  if (/angels-in-the-snow/.test(src)) return "object-[50%_48%]";
  if (/lisa\.jpg|greatest-gift/.test(src)) return "object-[50%_42%]";
  return "object-center";
}

const ProjectShowcasePage = () => {
  const { slug } = useParams();
  if (slug === "rhoze") return <StudioNote />;
  const project = showcaseProject(slug);

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-medium tracking-tight">That project is not in {PRODUCT_NAME}.</h1>
        <Link to="/home" className="mt-4 inline-flex min-h-11 items-center underline">Back home</Link>
      </div>
    );
  }

  return (
    <article className="relative -mx-4 -mt-4 overflow-hidden bg-transparent px-4 py-6 text-[#231F20] md:-mx-8 md:-mt-8 md:px-8">
      {/* Flat light ground. The old wash left a teal strip under the app header. */}
      <div className="relative mx-auto max-w-5xl">
        <Link to="/home" className="inline-flex min-h-11 items-center gap-1 text-sm text-[#231F20]/70">
          <ArrowLeft className="h-4 w-4" /> {PRODUCT_NAME}
        </Link>
        <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">{project.place}</p>
        <h1 className="mt-2 text-4xl font-medium tracking-tight sm:text-6xl">{project.name}</h1>
        <p className="mt-3 max-w-2xl text-base font-light leading-relaxed">{project.oneLiner}</p>

        {project.image && (
          <div className="relative mt-8">
            <CoverFill src={project.image} position={showcaseFocus(project.image)} frameClass="aspect-video w-full rounded-[1.7rem] shadow-[0_30px_80px_-40px_rgba(35,31,32,.7)]" />
          </div>
        )}
        {project.imageNote && <p className="mt-3 max-w-2xl text-sm font-light text-[#231F20]/65">{project.imageNote}</p>}

        <ShowcaseGallery gallery={project.gallery} />

        <section className="mt-8 rounded-[1.6rem] rz-liquid p-5">
          <h2 className="text-lg font-medium">Back this work</h2>
          <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
            Open the pitch and read the goal in Canadian dollars.
          </p>
          {/* Cozal's live pitch is the deal room, not the Flow deck. */}
          <Link to={project.id === "cozal" ? "/pitch/cozal-live-run" : "/pitch"} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">
            Open the pitch
          </Link>
        </section>

        <ProjectProof project={project} />

        <ShowcaseCatalog releases={project.releases} />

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

function ShowcaseGallery({ gallery }: { gallery: NonNullable<ReturnType<typeof showcaseProject>>["gallery"] }) {
  if (gallery.length < 2) return null;
  return (
    <ul className="mt-5 flex gap-3 overflow-x-auto pb-2" aria-label="Project images">
      {gallery.map((still) => (
        <li key={still.src} className="w-56 shrink-0">
          {/* Square album art keeps its title. Other stills stay 4/5. */}
          <CoverFill src={still.src} alt={still.caption} position={showcaseFocus(still.src)} frameClass={`${coverSlot(still.src, "aspect-[4/5]")} w-full rounded-2xl shadow-[0_18px_40px_-28px_rgba(35,31,32,.8)]`} />
          <p className="mt-2 text-xs font-light text-[#231F20]/70">{still.caption}</p>
        </li>
      ))}
    </ul>
  );
}

function ShowcaseCatalog({ releases }: { releases: NonNullable<ReturnType<typeof showcaseProject>>["releases"] }) {
  if (releases.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-medium">Catalog</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {releases.map((release) => (
          <li key={release.title} className="overflow-hidden rounded-[1.4rem] rz-liquid">
            {/* Square slots keep album titles whole. Wider stills stay 4/3 and face-safe. */}
            {release.image && <CoverFill src={release.image} alt={release.title} position={showcaseFocus(release.image)} frameClass={`${coverSlot(release.image, "aspect-[4/3]")} w-full`} />}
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
  );
}

function ProjectProof({ project }: { project: NonNullable<ReturnType<typeof showcaseProject>> }) {
  if (!project.hasToken || project.id === "server-incognito") return null;
  return (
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
  );
}

export default ProjectShowcasePage;
