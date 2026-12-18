import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AccountType, ProfileSectionId } from "@/lib/profile/account";
import type { PreviewSectionData } from "@/lib/profile/preview";

const sb = supabase as any;

const EMPTY: PreviewSectionData = {
  projects: [],
  works: [],
  following: [],
  supported: [],
  saved: [],
  activity: [],
  opportunities: [],
  collaborations: [],
  partnerships: [],
  team: [],
  disclosures: [],
  badges: [],
};

const PROJECT_COLUMNS = "id, title, description, status, cover_color, cover_image_url";

async function safe<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch {
    return fallback;
  }
}

async function loadProjects(userId: string) {
  return safe(async () => {
    const { data, error } = await sb
      .from("projects")
      .select(PROJECT_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(24);
    if (error) throw error;
    return data ?? [];
  }, []);
}

async function loadWorks(userId: string) {
  return safe(async () => {
    const [{ data: works, error: worksError }, { data: posts, error: postsError }] = await Promise.all([
      sb.from("works").select("id, title, kind, cover_url, thumbnail_url").eq("user_id", userId).is("archived_at", null).order("created_at", { ascending: false }).limit(24),
      sb.from("flow_items").select("id, title, category").eq("user_id", userId).order("created_at", { ascending: false }).limit(12),
    ]);
    if (worksError) throw worksError;
    if (postsError) throw postsError;
    const fromWorks = (works ?? []).map((work: any) => ({
      id: work.id,
      title: work.title || "Untitled",
      kind: work.kind || "work",
    }));
    const fromPosts = (posts ?? []).map((post: any) => ({
      id: post.id,
      title: post.title || "Flow post",
      kind: "post",
    }));
    return [...fromWorks, ...fromPosts].slice(0, 24);
  }, []);
}

async function loadFollowing(userId: string) {
  return safe(async () => {
    const { data: conns, error } = await sb
      .from("connections")
      .select("following_id")
      .eq("follower_id", userId)
      .eq("type", "follow")
      .eq("status", "active")
      .limit(24);
    if (error) throw error;
    const ids = (conns ?? []).map((row: any) => row.following_id).filter(Boolean);
    if (!ids.length) return [];
    const { data: people, error: peopleError } = await sb
      .from("profiles")
      .select("user_id, display_name, username, avatar_url, headline")
      .in("user_id", ids);
    if (peopleError) throw peopleError;
    return people ?? [];
  }, []);
}

async function loadCheers(userId: string, isManager: boolean) {
  return safe(async () => {
    let query = sb
      .from("project_cheers")
      .select("project_id, shared_to_profile")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(24);
    if (!isManager) query = query.eq("shared_to_profile", true);
    const { data: rows, error } = await query;
    if (error) throw error;
    const ids = Array.from(new Set((rows ?? []).map((row: any) => row.project_id).filter(Boolean)));
    if (!ids.length) return [];
    const { data: projects, error: projectsError } = await sb
      .from("projects")
      .select(PROJECT_COLUMNS)
      .in("id", ids);
    if (projectsError) throw projectsError;
    return projects ?? [];
  }, []);
}

async function loadDisclosures(userId: string, relationship: string, isManager: boolean) {
  return safe(async () => {
    let query = sb
      .from("profile_public_projects")
      .select("id, title, summary, relationship, project_id, is_public")
      .eq("profile_user_id", userId)
      .eq("relationship", relationship)
      .order("created_at", { ascending: false })
      .limit(24);
    if (!isManager) query = query.eq("is_public", true);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((row: any) => ({
      id: row.id,
      title: row.title,
      summary: row.summary ?? undefined,
      relationship: row.relationship,
      project_id: row.project_id ?? undefined,
    }));
  }, []);
}

async function loadSection(
  userId: string,
  section: ProfileSectionId,
  account: AccountType,
  isManager: boolean,
): Promise<PreviewSectionData> {
  const next: PreviewSectionData = { ...EMPTY };

  if (section === "projects" || section === "overview") {
    next.projects = await loadProjects(userId);
  }
  if (section === "overview" && account === "brand") {
    next.opportunities = await safe(async () => {
      const { data, error } = await sb
        .from("marketplace_listings")
        .select("id, title, description, category, listing_type")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(4);
      if (error) throw error;
      return data ?? [];
    }, []);
  }
  if (section === "portfolio" || section === "overview") {
    next.works = await loadWorks(userId);
  }
  if (section === "following") {
    next.following = await loadFollowing(userId);
  }
  if (section === "supported") {
    const [cheers, disclosed] = await Promise.all([
      loadCheers(userId, isManager),
      loadDisclosures(userId, "supported", isManager),
    ]);
    next.supported = cheers;
    next.disclosures = disclosed;
  }
  if (section === "portfolio" && account === "investor") {
    next.disclosures = await loadDisclosures(userId, "investment", isManager);
  }
  if (section === "saved") {
    next.saved = await safe(async () => {
      let query = sb
        .from("saved_items")
        .select("id, item_type, item_id, shared_to_profile")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(24);
      if (!isManager) query = query.eq("shared_to_profile", true);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        id: row.id,
        item_type: row.item_type,
        title: row.item_type,
      }));
    }, []);
  }
  if (section === "activity") {
    next.activity = await safe(async () => {
      const [{ data: actions, error: actionError }, { data: comments, error: commentError }] = await Promise.all([
        sb.from("flow_interactions").select("id, action, flow_item_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(12),
        sb.from("flow_comments").select("id, flow_item_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(8),
      ]);
      if (actionError) throw actionError;
      if (commentError) throw commentError;
      const itemIds = Array.from(new Set([
        ...(actions ?? []).map((row: any) => row.flow_item_id),
        ...(comments ?? []).map((row: any) => row.flow_item_id),
      ].filter(Boolean)));
      const titles = new Map<string, string>();
      if (itemIds.length) {
        const { data: items } = await sb.from("flow_items").select("id, title").in("id", itemIds);
        (items ?? []).forEach((item: any) => titles.set(item.id, item.title || "A public post"));
      }
      return [
        ...(actions ?? []).map((row: any) => ({
          id: row.id,
          action: row.action || "activity",
          title: titles.get(row.flow_item_id) || "A public post",
        })),
        ...(comments ?? []).map((row: any) => ({
          id: row.id,
          action: "comment",
          title: titles.get(row.flow_item_id) || "A public post",
        })),
      ];
    }, []);
  }
  if (section === "opportunities") {
    next.opportunities = await safe(async () => {
      const { data, error } = await sb
        .from("marketplace_listings")
        .select("id, title, description, category, listing_type")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(24);
      if (error) throw error;
      return data ?? [];
    }, []);
  }
  if (section === "collaborations") {
    next.collaborations = await safe(async () => {
      const { data: rows, error } = await sb
        .from("project_collaborators")
        .select("project_id")
        .eq("user_id", userId)
        .limit(24);
      if (error) throw error;
      const ids = Array.from(new Set((rows ?? []).map((row: any) => row.project_id).filter(Boolean)));
      if (!ids.length) return [];
      const { data: projects, error: projectsError } = await sb
        .from("projects")
        .select(PROJECT_COLUMNS)
        .in("id", ids);
      if (projectsError) throw projectsError;
      return projects ?? [];
    }, []);
  }
  if (section === "partnerships") {
    next.partnerships = await safe(async () => {
      let query = sb
        .from("profile_partnerships")
        .select("id, partner_name, summary, status")
        .eq("profile_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(24);
      if (!isManager) query = query.eq("is_public", true);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    }, []);
  }
  if (section === "team") {
    next.team = await safe(async () => {
      let query = sb
        .from("profile_team_members")
        .select("id, display_name, role_title")
        .eq("profile_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(24);
      if (!isManager) query = query.eq("is_public", true);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    }, []);
  }

  return next;
}

export function useProfileSectionData(options: {
  userId: string;
  section: ProfileSectionId;
  account: AccountType;
  isManager: boolean;
  enabled: boolean;
  preview: PreviewSectionData | null;
}) {
  const query = useQuery({
    queryKey: ["unified-profile-section", options.userId, options.section, options.account, options.isManager],
    enabled: options.enabled && !options.preview,
    queryFn: () => loadSection(options.userId, options.section, options.account, options.isManager),
  });

  return {
    data: options.preview ?? query.data ?? EMPTY,
    isLoading: options.preview ? false : query.isLoading,
  };
}
