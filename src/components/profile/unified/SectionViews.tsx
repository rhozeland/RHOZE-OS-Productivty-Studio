import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Award, Briefcase, Loader2 } from "lucide-react";
import ProfileBentoCanvas from "@/components/profile/ProfileBentoCanvas";
import ProfileBadges from "@/components/profile/ProfileBadges";
import ProfileProjectCard from "@/components/profile/ProfileProjectCard";
import { EmptyState } from "@/components/ui/empty-state";
import {
  asExperience,
  asLookingFor,
  asServices,
  type AccountType,
  type ProfileSectionId,
  type PublicProfileLike,
} from "@/lib/profile/account";
import type { PreviewSectionData } from "@/lib/profile/preview";

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-border/50 bg-card/80 px-5 py-5 sm:px-6">
      <h2 className="font-display text-xl text-foreground">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground max-w-2xl">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">Nothing listed yet.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className="rounded-full border border-border bg-[#F4F6F7] px-3 py-1 text-xs text-[#231F20]">
          {item}
        </span>
      ))}
    </div>
  );
}

export function SectionBody({
  section,
  account,
  profile,
  userId,
  isManager,
  data,
  isLoading,
  preview,
  onStartProject,
}: {
  section: ProfileSectionId;
  account: AccountType;
  profile: PublicProfileLike;
  userId: string;
  isManager: boolean;
  data: PreviewSectionData;
  isLoading: boolean;
  preview: boolean;
  onStartProject?: () => void;
}) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (section === "overview") {
    const experience = asExperience(profile.experience);
    const skills = [...(profile.skills ?? []), ...(profile.mediums ?? [])].filter(Boolean);
    return (
      <div className="space-y-4">
        <Panel
          title="Overview"
          hint={account === "brand" ? profile.mission || undefined : profile.headline || undefined}
        >
          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
            {profile.introduction || profile.bio || "No introduction yet."}
          </p>
          {account === "investor" && profile.investor_kind && (
            <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">
              {profile.investor_kind === "organization" ? "Organization" : "Individual"}
            </p>
          )}
          {account === "investor" && (
            <div className="mt-4">
              <Chips items={[...(profile.investment_interests ?? []), ...(profile.preferred_stages ?? [])]} />
            </div>
          )}
          {account === "brand" && data.opportunities.length > 0 && (
            <ul className="mt-5 space-y-2">
              {data.opportunities.slice(0, 2).map((item) => (
                <li key={item.id}>
                  <Link to={`/marketplace/${item.id}`} className="text-sm font-medium text-foreground hover:underline">
                    {item.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">{item.category}</p>
                </li>
              ))}
            </ul>
          )}
          {skills.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Skills and categories</p>
              <Chips items={skills.slice(0, 8)} />
            </div>
          )}
          {experience.length > 0 && (
            <ul className="mt-5 space-y-3">
              {experience.map((item) => (
                <li key={item.id} className="border-t border-border/60 pt-3">
                  <p className="text-sm font-medium text-foreground">{item.title}{item.org ? ` · ${item.org}` : ""}</p>
                  {item.period && <p className="text-xs text-muted-foreground">{item.period}</p>}
                  {item.summary && <p className="mt-1 text-sm text-foreground/80">{item.summary}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {account === "creator" && !preview && (
          <ProfileBentoCanvas
            userId={userId}
            isOwnProfile={isManager}
            displayName={profile.display_name || profile.username || "Creator"}
            onStartProject={onStartProject}
          />
        )}
        {account === "creator" && preview && <ProjectGrid projects={data.projects} />}
        {account === "brand" && data.projects.length > 0 && <ProjectGrid projects={data.projects} />}
      </div>
    );
  }

  if (section === "portfolio") {
    if (account === "investor") {
      return (
        <Panel title="Portfolio" hint="Investments this profile has chosen to share. Terms and amounts stay private.">
          <DisclosureList rows={data.disclosures} />
        </Panel>
      );
    }
    if (!data.works.length) {
      return <EmptyState icon={Briefcase} title="No portfolio pieces yet" description="Published images, video, and releases show up here." size="sm" />;
    }
    return (
      <Panel title="Portfolio">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {data.works.map((work) => (
            <Link
              key={work.id}
              to={work.kind === "post" ? `/flow?item=${work.id}` : `/works/${work.id}`}
              className="rounded-2xl border border-border/60 bg-[#F4F6F7] p-4 min-h-28 flex flex-col justify-between hover:border-foreground/30"
            >
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{work.kind}</span>
              <span className="font-display text-lg leading-tight text-[#231F20]">{work.title}</span>
            </Link>
          ))}
        </div>
      </Panel>
    );
  }

  if (section === "projects" || section === "collaborations") {
    const projects = section === "collaborations" ? data.collaborations : data.projects;
    const title = section === "collaborations" ? "Collaborations" : "Projects";
    if (!projects.length) {
      return <EmptyState icon={Briefcase} title={`No ${title.toLowerCase()} yet`} description="Public projects appear here." size="sm" />;
    }
    return (
      <Panel title={title}>
        <ProjectGrid projects={projects} />
      </Panel>
    );
  }

  if (section === "looking_for") {
    const looking = asLookingFor(profile.looking_for);
    const rows = [
      ["Collaborations", looking.collaborations],
      ["Team", looking.team],
      ["Funding", looking.funding],
      ["Brand partnerships", looking.partnerships],
      ["Opportunities", looking.opportunities],
    ].filter((row) => row[1]);
    return (
      <Panel title="Looking for" hint="What this creator is open to. No private offers are listed.">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nothing listed yet.</p> : (
          <ul className="space-y-3">
            {rows.map(([label, text]) => (
              <li key={label} className="rounded-2xl border border-border/60 px-4 py-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className="mt-1 text-sm text-foreground">{text}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "services") {
    const services = asServices(profile.services).filter(() => profile.show_offerings !== false);
    return (
      <Panel title="Services" hint={profile.work_preferences || "Rates shown here are public copy this creator chose to share."}>
        {services.length === 0 ? <p className="text-sm text-muted-foreground">No public services yet.</p> : (
          <ul className="space-y-3">
            {services.map((service) => (
              <li key={service.id} className="rounded-2xl border border-border/60 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-foreground">{service.title}</p>
                  {service.available && (
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-[#231F20]">
                      <span className="h-1.5 w-1.5 rounded-full rhoze-gradient" /> Open
                    </span>
                  )}
                </div>
                {service.summary && <p className="mt-1 text-sm text-muted-foreground">{service.summary}</p>}
                {service.rate_label && <p className="mt-2 text-xs text-foreground">{service.rate_label}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "following") {
    return (
      <Panel title="Following">
        {data.following.length === 0 ? <p className="text-sm text-muted-foreground">Not following anyone publicly yet.</p> : (
          <ul className="divide-y divide-border/60">
            {data.following.map((person) => (
              <li key={person.user_id}>
                <Link to={`/profiles/${person.user_id}`} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block text-sm font-medium text-foreground">{person.display_name || person.username}</span>
                    <span className="block text-xs text-muted-foreground">@{person.username}</span>
                  </span>
                  {person.headline && <span className="text-xs text-muted-foreground">{person.headline}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "supported") {
    return (
      <Panel title="Supported projects" hint="Public support only. Payments, wallets, and terms are not shown.">
        <DisclosureList rows={data.disclosures} />
        {data.supported.length > 0 && (
          <div className="mt-4">
            <ProjectGrid projects={data.supported} />
          </div>
        )}
        {data.disclosures.length === 0 && data.supported.length === 0 && (
          <p className="text-sm text-muted-foreground">No publicly shared support yet.</p>
        )}
      </Panel>
    );
  }

  if (section === "saved") {
    return (
      <Panel title="Saved" hint="Only saves this profile has shared.">
        {data.saved.length === 0 ? <p className="text-sm text-muted-foreground">No shared saves.</p> : (
          <ul className="space-y-2">
            {data.saved.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border/60 px-4 py-3 text-sm">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{item.item_type}</span>
                <p className="text-foreground">{item.title}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "activity") {
    return (
      <Panel title="Activity" hint="Public likes, comments, and shares. Nothing financial.">
        {data.activity.length === 0 ? <p className="text-sm text-muted-foreground">No public activity shared.</p> : (
          <ul className="space-y-2">
            {data.activity.map((item) => (
              <li key={item.id} className="text-sm text-foreground">
                <span className="text-muted-foreground capitalize">{item.action}</span>
                {" · "}
                {item.title}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "opportunities") {
    return (
      <Panel title="Opportunities" hint="Open calls. Applicant details stay off this page.">
        {data.opportunities.length === 0 ? <p className="text-sm text-muted-foreground">No open calls right now.</p> : (
          <ul className="space-y-3">
            {data.opportunities.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border/60 px-4 py-3">
                <Link to={`/marketplace/${item.id}`} className="text-sm font-medium text-foreground hover:underline">
                  {item.title}
                </Link>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                  {item.category} · {item.listing_type.replace(/_/g, " ")}
                </p>
                {item.description && <p className="mt-2 text-sm text-muted-foreground">{item.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "partnerships") {
    return (
      <Panel title="Partnerships" hint="Named public partners. Contracts are not shown.">
        {data.partnerships.length === 0 ? <p className="text-sm text-muted-foreground">No public partnerships yet.</p> : (
          <ul className="space-y-3">
            {data.partnerships.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border/60 px-4 py-3">
                <p className="text-sm font-medium text-foreground">{item.partner_name}</p>
                {item.status && <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{item.status}</p>}
                {item.summary && <p className="mt-1 text-sm text-muted-foreground">{item.summary}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "team") {
    return (
      <Panel title="Team" hint="People this organization has chosen to list.">
        {data.team.length === 0 ? <p className="text-sm text-muted-foreground">No public team members yet.</p> : (
          <ul className="space-y-2">
            {data.team.map((member) => (
              <li key={member.id} className="flex items-center justify-between rounded-2xl border border-border/60 px-4 py-3">
                <span className="text-sm font-medium text-foreground">{member.display_name}</span>
                {member.role_title && <span className="text-xs text-muted-foreground">{member.role_title}</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    );
  }

  if (section === "interests") {
    const interests = [...(profile.investment_interests ?? []), ...(profile.preferred_stages ?? [])];
    return (
      <Panel title="Interests" hint="Industries, categories, and stages this investor wants to see.">
        <Chips items={interests} />
      </Panel>
    );
  }

  return (
    <Panel title="Achievements" hint="Rhoze Pass badges and public milestones.">
      {preview ? (
        <ul className="flex flex-wrap gap-2">
          {data.badges.map((badge) => (
            <li key={badge.id} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs">
              <Award className="h-3.5 w-3.5 text-[#231F20]" />
              <span className="font-medium text-foreground">{badge.label}</span>
            </li>
          ))}
        </ul>
      ) : (
        <ProfileBadges userId={userId} />
      )}
    </Panel>
  );
}

function ProjectGrid({ projects }: { projects: PreviewSectionData["projects"] }) {
  const navigate = useNavigate();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {projects.map((project) => (
        <ProfileProjectCard
          key={project.id}
          project={{ ...project, cover_color: project.cover_color || "#231F20" }}
          onOpen={() => navigate(`/projects/${project.id}`)}
        />
      ))}
    </div>
  );
}

function DisclosureList({ rows }: { rows: PreviewSectionData["disclosures"] }) {
  if (!rows.length) return null;
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.id} className="rounded-2xl border border-border/60 px-4 py-3">
          {row.project_id ? (
            <Link to={`/projects/${row.project_id}`} className="text-sm font-medium text-foreground hover:underline">{row.title}</Link>
          ) : (
            <p className="text-sm font-medium text-foreground">{row.title}</p>
          )}
          {row.summary && <p className="mt-1 text-sm text-muted-foreground">{row.summary}</p>}
        </li>
      ))}
    </ul>
  );
}
