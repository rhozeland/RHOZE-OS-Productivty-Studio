import { supabase } from "@/integrations/supabase/client";

export type FeedScope = "all" | "following" | "supporting";
export type FeedKind = "all" | "updates" | "works";
export type FeedProfile = { user_id: string; display_name: string | null; username: string | null; avatar_url: string | null };
export type FeedNetwork = {
  following: string[]; supporting: string[]; pitchIds: string[]; followedPitchIds: string[]; supportedPitchIds: string[]; projectIds: string[];
  profiles: FeedProfile[];
};
export type PersonalFeedItem = {
  id: string; rowId: string; at: string; type: "work" | "update" | "pitch";
  authorId: string; title: string; body: string | null; href: string;
  image: string | null; media: string | null; mediaType: "image" | "audio" | "video" | null;
  projectTitle?: string; following: boolean; supporting: boolean;
};
export type FeedCursor = { at: string; rowId: string };
const PAGE_SIZE = 20;
const unique = (ids: string[]) => [...new Set(ids.filter(Boolean))];
const chunks = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / 80) }, (_, i) => ids.slice(i * 80, i * 80 + 80));
// Existing tables have separate policies; every read uses the signed-in client.
async function rows(query: any): Promise<any[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}
async function all(makeQuery: () => any): Promise<any[]> {
  const out: any[] = [];
  for (let offset = 0; ;) {
    const page = await rows(makeQuery().range(offset, offset + 499));
    out.push(...page);
    if (!page.length) return out;
    // Continue even after a short page: a project API cap can be lower than 500.
    offset += page.length;
  }
}
async function byIds(table: string, columns: string, field: string, ids: string[]) {
  return (await Promise.all(chunks(unique(ids)).map((part) => all(() => (supabase as any).from(table).select(columns).in(field, part).order(field).order("id"))))).flat();
}

export async function loadFeedNetwork(userId: string): Promise<FeedNetwork> {
  // Subscription keys reference profiles.id, not the sign-in user UUID.
  const viewerProfiles = await rows(supabase.from("profiles").select("id").eq("user_id", userId));
  const viewerProfileId = viewerProfiles[0]?.id;
  const [follows, pitchFollows, pledges, cheers, backings, subs] = await Promise.all([
    all(() => supabase.from("follows").select("following_id").eq("follower_id", userId).order("following_id")),
    all(() => supabase.from("pitch_follows").select("pitch_id").eq("user_id", userId).order("pitch_id")),
    all(() => supabase.from("pledges").select("id,pitch_id").eq("backer_id", userId).eq("status", "paid").order("id")),
    all(() => supabase.from("project_cheers").select("id,project_id").eq("user_id", userId).order("id")),
    all(() => supabase.from("backings").select("id,project_id").eq("backer_id", userId).eq("status", "verified").order("id")),
    viewerProfileId ? all(() => supabase.from("creator_subscriptions").select("id,creator_id").eq("subscriber_id", viewerProfileId).eq("status", "active").order("id")) : [],
  ]);
  const following = unique(follows.map((row) => row.following_id));
  const supportedPitchIds = unique(pledges.map((row) => row.pitch_id));
  const followedPitchIds = unique(pitchFollows.map((row) => row.pitch_id));
  const pitchIds = unique([...followedPitchIds, ...supportedPitchIds]);
  const projectIds = unique([...cheers, ...backings].map((row) => row.project_id));
  const [pitches, projects, subscribers] = await Promise.all([
    byIds("pitches", "id,creator_id", "id", pitchIds),
    byIds("projects", "id,user_id", "id", projectIds),
    byIds("profiles", "id,user_id", "id", subs.map((row) => row.creator_id)),
  ]);
  const supporting = unique([
    ...pitches.filter((row) => supportedPitchIds.includes(row.id)).map((row) => row.creator_id),
    ...projects.map((row) => row.user_id), ...subscribers.map((row) => row.user_id),
  ]);
  // Following a pitch also brings in its creator's work, without claiming paid support.
  const followedCreators = unique([...following, ...pitches.filter((row) => followedPitchIds.includes(row.id)).map((row) => row.creator_id)]);
  const profiles = await byIds("profiles", "id,user_id,display_name,username,avatar_url", "user_id", [...followedCreators, ...supporting]);
  return { following: followedCreators, supporting, pitchIds, followedPitchIds, supportedPitchIds, projectIds, profiles };
}

export function feedAuthors(network: FeedNetwork, scope: FeedScope) {
  return unique(scope === "following" ? network.following : scope === "supporting" ? network.supporting : [...network.following, ...network.supporting]);
}
export function mergeFeedItems(items: PersonalFeedItem[], cursor?: FeedCursor | null) {
  const distinct = [...new Map(items.map((item) => [item.id, item])).values()];
  return distinct.filter((item) => !cursor || item.at < cursor.at || (item.at === cursor.at && item.rowId < cursor.rowId))
    .sort((a, b) => b.at.localeCompare(a.at) || b.rowId.localeCompare(a.rowId));
}
function mediaType(kind: string | null): PersonalFeedItem["mediaType"] {
  if (/audio|music/.test(kind ?? "")) return "audio";
  if (/video|visual/.test(kind ?? "")) return "video";
  if (/image|photo/.test(kind ?? "")) return "image";
  return null;
}

export async function loadPersonalFeed(network: FeedNetwork, scope: FeedScope, kind: FeedKind, cursor?: FeedCursor | null) {
  const authors = feedAuthors(network, scope);
  const relationships = (authorId: string) => ({ following: network.following.includes(authorId), supporting: network.supporting.includes(authorId) });
  const recent = async (table: string, columns: string, field: string, ids: string[], customize = (q: any) => q) => {
    return (await Promise.all(chunks(unique(ids)).map(async (part) => {
      let q = customize((supabase as any).from(table).select(columns).in(field, part));
      if (cursor) q = q.or(`created_at.lt.${cursor.at},and(created_at.eq.${cursor.at},id.lt.${cursor.rowId})`);
      return rows(q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE_SIZE + 1));
    }))).flat();
  };
  const directPitches = scope === "following" ? network.followedPitchIds : scope === "supporting" ? network.supportedPitchIds : network.pitchIds;
  const [ownedPitches, watchedPitches, publicProjects, watchedProjects] = kind === "works" ? [[], [], [], []] : await Promise.all([
    byIds("pitches", "id,creator_id,title,slug,cover", "creator_id", authors),
    byIds("pitches", "id,creator_id,title,slug,cover", "id", directPitches),
    byIds("projects", "id,user_id,title,public_slug,is_public,cover_image_url", "user_id", authors),
    scope === "following" ? [] : byIds("projects", "id,user_id,title,public_slug,is_public,cover_image_url", "id", network.projectIds),
  ]);
  const pitches = new Map([...ownedPitches, ...watchedPitches].map((row) => [row.id, row]));
  const projects = new Map([...publicProjects, ...watchedProjects].filter((row) => row.is_public && row.public_slug).map((row) => [row.id, row]));
  const [works, flow, updates, backerUpdates, stories] = await Promise.all([
    kind === "updates" ? [] : recent("works", "id,user_id,title,description,kind,mime_type,file_url,thumbnail_url,created_at", "user_id", authors, (q) => q.is("archived_at", null)),
    // Linked work is loaded through works and its visibility rules, never a public duplicate.
    kind === "updates" ? [] : recent("flow_items", "id,user_id,title,description,content_type,file_url,created_at", "user_id", authors, (q) => q.is("archived_at", null).is("work_id", null)),
    kind === "works" ? [] : recent("pitch_updates", "id,pitch_id,creator_id,body,audience,created_at", "pitch_id", [...pitches.keys()], (q) => q.eq("audience", "public")),
    // The existing update policy doesn't enforce audience: never request backer
    // updates for pitches without a paid pledge, nor any holder-only updates.
    kind === "works" ? [] : recent("pitch_updates", "id,pitch_id,creator_id,body,audience,created_at", "pitch_id", [...pitches.keys()].filter((id) => network.supportedPitchIds.includes(id)), (q) => q.eq("audience", "backers")),
    kind === "works" ? [] : recent("project_story_updates", "id,project_id,user_id,title,body,image_url,created_at", "project_id", [...projects.keys()], (q) => q.eq("is_public", true)),
  ]);
  const items: PersonalFeedItem[] = [
    ...works.map((row) => ({ id: `work-${row.id}`, rowId: row.id, at: row.created_at, type: "work" as const, authorId: row.user_id, title: row.title || "New work", body: row.description, href: `/works/${row.id}`, image: row.thumbnail_url, media: row.file_url, mediaType: mediaType(row.mime_type || row.kind), ...relationships(row.user_id) })),
    ...flow.map((row) => ({ id: `flow-${row.id}`, rowId: row.id, at: row.created_at, type: "work" as const, authorId: row.user_id, title: row.title || "New work", body: row.description, href: `/profiles/${row.user_id}?tab=works`, image: null, media: row.file_url, mediaType: mediaType(row.content_type), ...relationships(row.user_id) })),
    ...[...updates, ...backerUpdates].map((row) => { const pitch = pitches.get(row.pitch_id); return { id: `pitch-update-${row.id}`, rowId: row.id, at: row.created_at, type: "update" as const, authorId: row.creator_id, title: pitch.title, projectTitle: pitch.title, body: row.body, href: `/pitch/${pitch.slug || pitch.id}`, image: pitch.cover, media: null, mediaType: null, ...relationships(pitch.creator_id) }; }),
    ...stories.map((row) => { const project = projects.get(row.project_id); return { id: `story-${row.id}`, rowId: row.id, at: row.created_at, type: "update" as const, authorId: project.user_id, title: row.title, projectTitle: project.title, body: row.body, href: `/release/${project.public_slug}`, image: row.image_url, media: null, mediaType: null, ...relationships(project.user_id) }; }),
  ];
  const sorted = mergeFeedItems(items, cursor);
  const page = sorted.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return { items: page, next: sorted.length > PAGE_SIZE && last ? { at: last.at, rowId: last.rowId } : null };
}