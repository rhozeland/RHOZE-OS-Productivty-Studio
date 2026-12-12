/**
 * ActiveProjectsLane — "Building Now" horizontal scroller.
 *
 * Each card surfaces: artist avatar+name (top-left), project title (bold),
 * milestone progress bar (X of Y complete), supporter + like counts
 * (bottom-right), and a hover-reveal "Back this" pill.
 */
import { Link } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Heart, Users, Rocket, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isBlockedRhozeTitle } from "@/lib/rhoze-catalog";
import { FollowPill, ProgressPill, TiltCard } from "@/components/motion/Tactile";

type Owner = {
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type Row = {
  id: string;
  title: string;
  public_slug: string;
  cheer_count: number | null;
  tokenize_ready: boolean | null;
  cover_color: string | null;
  cover_image_url: string | null;
  owner: Owner | null;
  milestonesTotal: number;
  milestonesDone: number;
};

interface ActiveProjectsLaneProps {
  limit?: number;
  title?: string;
  eyebrow?: string;
}

const ActiveProjectsLane = ({ limit = 12, title = "Building Now", eyebrow = "Live progress" }: ActiveProjectsLaneProps) => {
  const { data = [], isLoading } = useQuery({
    queryKey: ["discover-active-projects", limit],
    staleTime: 60_000,
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await supabase
        .from("projects")
        .select(
          "id, title, public_slug, cheer_count, tokenize_ready, cover_color, cover_image_url, user_id",
        )
        .eq("is_public", true)
        .not("public_slug", "is", null)
        .order("cheer_count", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      const rows = data ?? [];
      const userIds = Array.from(new Set(rows.map((r: any) => r.user_id)));
      const projectIds = rows.map((r: any) => r.id);

      const profilesRes: { data: any[] | null } = userIds.length
        ? await (supabase as any)
            .from("profiles")
            .select("user_id, display_name, username, avatar_url")
            .in("user_id", userIds)
        : { data: [] };
      const milestonesRes: { data: any[] | null } = projectIds.length
        ? await (supabase as any)
            .from("project_milestones")
            .select("project_id, status")
            .in("project_id", projectIds)
        : { data: [] };



      const profileMap = new Map<string, Owner>();
      (profilesRes.data ?? []).forEach((p: any) =>
        profileMap.set(p.user_id, {
          display_name: p.display_name,
          username: p.username,
          avatar_url: p.avatar_url,
        }),
      );

      const msTotals = new Map<string, { total: number; done: number }>();
      (milestonesRes.data ?? []).forEach((m: any) => {
        const t = msTotals.get(m.project_id) ?? { total: 0, done: 0 };
        t.total += 1;
        if (m.status === "approved" || m.status === "completed") t.done += 1;
        msTotals.set(m.project_id, t);
      });

      return rows.map((r: any) => {
        const t = msTotals.get(r.id) ?? { total: 0, done: 0 };
        return {
          ...r,
          owner: profileMap.get(r.user_id) ?? null,
          milestonesTotal: t.total,
          milestonesDone: t.done,
        };
      });
    },
  });

  if (!isLoading && data.length === 0) return null;
  const rows = data.filter((project) => !isBlockedRhozeTitle(project.title));
  if (!isLoading && rows.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground/70 font-semibold mb-0.5">
            {eyebrow}
          </p>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-foreground">
            {title}
          </h2>
        </div>
        <Link
          to="/projects"
          className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
        >
          See all <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {rows.map((project) => (
          <ActiveProjectCard key={project.id} project={project} />
        ))}
      </div>
    </section>
  );
};

function ActiveProjectCard({ project }: { project: Row }) {
  const [following, setFollowing] = useState(false);
  const ownerName = project.owner?.display_name ?? project.owner?.username ?? "Creator";
  const total = project.milestonesTotal;
  const done = project.milestonesDone;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const supporters = project.cheer_count ?? 0;

  return (
    <TiltCard
      className="flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/80 backdrop-blur-sm"
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-md">
          <Sparkles className="h-3 w-3" /> Back this
        </span>
      }
    >
      <Link to={`/release/${project.public_slug}`} className="block">
        <div
          className="relative aspect-[16/10] w-full bg-muted"
          style={
            project.cover_image_url
              ? undefined
              : {
                  backgroundImage: `linear-gradient(135deg, ${project.cover_color ?? "hsl(292 84% 61%)"}, hsl(330 85% 60%))`,
                }
          }
        >
          {project.cover_image_url && (
            <img src={project.cover_image_url} alt={project.title} className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="absolute left-2 top-2 inline-flex max-w-[75%] items-center gap-1.5 rounded-full border border-border/40 bg-background/85 py-0.5 pl-0.5 pr-2 backdrop-blur-md">
            <span className="truncate text-[11px] font-medium text-foreground">{ownerName}</span>
          </div>
          {project.tokenize_ready && (
            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-foreground/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-background">
              <Rocket className="h-2.5 w-2.5" /> Coin
            </span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col space-y-2.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-sm font-bold leading-snug text-foreground">{project.title}</p>
          <FollowPill following={following} onChange={setFollowing} />
        </div>
        <ProgressPill value={pct} label={total > 0 ? `${done} of ${total} milestones` : "Milestones"} />
        <div className="mt-auto flex items-center justify-end gap-3 pt-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" title="Supporters">
            <Users className="h-3 w-3" />
            <span className="tabular-nums">{supporters}</span>
          </span>
          <span className="inline-flex items-center gap-1" title="Likes">
            <Heart className="h-3 w-3" />
            <span className="tabular-nums">{supporters}</span>
          </span>
        </div>
      </div>
    </TiltCard>
  );
}

export default ActiveProjectsLane;
