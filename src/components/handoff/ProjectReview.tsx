/**
 * The project packet from rhozeland.com, shown before the person publishes it.
 * Each block is its own piece so the screen stays easy to read.
 */
import type { ReactNode } from "react";
import type { NormalizedHandoff } from "@/lib/handoff-contract";

export function ProjectReview({ snapshot }: { snapshot: NormalizedHandoff }) {
  return (
    <article className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
      <Cover url={snapshot.project.cover_url} />
      <div className="space-y-5 p-5">
        <ProjectTitle project={snapshot.project} />
        <RoadmapList items={snapshot.roadmap} />
        <TeamList people={snapshot.team} />
        <FileList files={snapshot.files} />
        <PaymentList payments={snapshot.payments} />
      </div>
    </article>
  );
}

function Cover({ url }: { url: string | null }) {
  if (!url) {
    return <div className="aspect-[16/9] w-full bg-gradient-to-br from-violet-500/30 via-sky-500/20 to-amber-400/20" />;
  }
  return (
    <img
      src={url}
      alt=""
      className="aspect-[16/9] w-full object-cover"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  );
}

function ProjectTitle({ project }: { project: NormalizedHandoff["project"] }) {
  return (
    <div>
      <h2 className="font-display text-3xl text-foreground">{project.title}</h2>
      {project.creator_name ? <p className="mt-1 text-sm text-muted-foreground">{project.creator_name}</p> : null}
      {project.summary ? <p className="mt-3 text-sm leading-relaxed text-foreground/80">{project.summary}</p> : null}
      <CategoryList categories={project.categories} />
    </div>
  );
}

function CategoryList({ categories }: { categories: string[] }) {
  if (!categories.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {categories.map((category) => (
        <span key={category} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
          {category}
        </span>
      ))}
    </div>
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

function RoadmapList({ items }: { items: NormalizedHandoff["roadmap"] }) {
  if (!items.length) return null;
  return (
    <Section title="Roadmap">
      <ol className="space-y-2">
        {items.map((item) => (
          <li key={item.title} className="rounded-2xl bg-muted/40 px-3 py-2">
            <p className="text-sm font-medium text-foreground">{item.title}</p>
            <RoadmapMeta item={item} />
          </li>
        ))}
      </ol>
    </Section>
  );
}

function RoadmapMeta({ item }: { item: NormalizedHandoff["roadmap"][number] }) {
  const when = item.due_on ? ` · ${item.due_on}` : "";
  const status = item.status ? ` · ${item.status}` : "";
  return <p className="text-xs text-muted-foreground">{item.deliverable}{when}{status}</p>;
}

function TeamList({ people }: { people: NormalizedHandoff["team"] }) {
  if (!people.length) return null;
  return (
    <Section title="Team">
      <ul className="space-y-1 text-sm">
        {people.map((person) => (
          <li key={`${person.name}-${person.role}`} className="flex justify-between gap-3">
            <span>{person.name}</span>
            <span className="text-muted-foreground">{person.role}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function FileList({ files }: { files: NormalizedHandoff["files"] }) {
  if (!files.length) return null;
  return (
    <Section title="Files">
      <ul className="space-y-1 text-sm">
        {files.map((file) => (
          <FileRow key={file.id || file.name} file={file} />
        ))}
      </ul>
    </Section>
  );
}

function FileRow({ file }: { file: NormalizedHandoff["files"][number] }) {
  const secure = /^https:\/\//i.test(file.url);
  return (
    <li>
      {secure ? (
        <a href={file.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">{file.name}</a>
      ) : (
        <span>{file.name}</span>
      )}
      {file.kind ? <span className="text-muted-foreground"> · {file.kind}</span> : null}
    </li>
  );
}

function PaymentList({ payments }: { payments: NormalizedHandoff["payments"] }) {
  if (!payments.length) return null;
  return (
    <Section title="Payments · only you can see these">
      <ul className="space-y-1 text-sm text-muted-foreground">
        {payments.map((payment) => (
          <li key={`${payment.label}-${payment.paid_at}`}>
            {payment.label} · {payment.status} · ${(payment.amount_cents / 100).toFixed(2)}
          </li>
        ))}
      </ul>
    </Section>
  );
}
