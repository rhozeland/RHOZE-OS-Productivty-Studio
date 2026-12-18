import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  EyeOff, Loader2, Sparkles, Image as ImageIcon, Play, Music, FileText,
  Calendar as CalendarIcon, FolderKanban, ExternalLink, Coins, Heart,
  Rocket, Inbox, Users, ArrowRight, Repeat2, HeartHandshake, Briefcase, Megaphone,
} from "lucide-react";
import AnnouncementsTab from "@/components/profile/AnnouncementsTab";
import SupportingTab from "@/components/profile/SupportingTab";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import VerifiedIPBadge from "@/components/works/VerifiedIPBadge";
import CreatorAvailabilityCalendar from "@/components/profile/CreatorAvailabilityCalendar";
import SupportFlowSheet from "@/components/profile/SupportFlowSheet";
import CreatorCoinsGallery from "@/components/profile/coins/CreatorCoinsGallery";
import ProfileGemHeader from "@/components/profile/ProfileGemHeader";
import { VipDirectAccessButton } from "@/components/profile/VipDirectAccessModal";
import { BoostProfileSheet } from "@/components/profile/BoostProfileSheet";
import FlowThumbnail from "@/components/flow/FlowThumbnail";
import FlowPostOwnerMenu from "@/components/profile/FlowPostOwnerMenu";
import TokenDiscoveryChip from "@/components/profile/TokenDiscoveryChip";
import { useUserNote } from "@/hooks/useNotes";
import { EmptyState } from "@/components/ui/empty-state";
import ShareCardModal from "@/components/share/ShareCardModal";
import ProfileProjectCard from "@/components/profile/ProfileProjectCard";
import LaunchCoinFlowModal from "@/components/launchpad/LaunchCoinFlowModal";
import StartProjectPicker from "@/components/project/StartProjectPicker";
import FollowingDialog from "@/components/profile/FollowingDialog";
import ProfileBentoCanvas from "@/components/profile/ProfileBentoCanvas";
import UnifiedProfile from "@/components/profile/unified/UnifiedProfile";
import { messagesOpen, resolveAccountType } from "@/lib/profile/account";
import { buildPreview } from "@/lib/profile/preview";

type TabKey = "projects" | "works" | "updates" | "reposts" | "supporting" | "opportunities";

const ProfileDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const isOwnProfile = user?.id === id;
  const isSample = id === "sample";
  const sampleType = isSample ? resolveAccountType({ account_type: searchParams.get("type") }) : "legacy";
  const sampleBundle = sampleType !== "legacy" ? buildPreview(sampleType) : null;
  const { data: profileNote } = useUserNote(id);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [launchCoinOpen, setLaunchCoinOpen] = useState(false);
  const [startProjectOpen, setStartProjectOpen] = useState(false);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState<{ id: string; title: string } | null>(null);
  const [followingOpen, setFollowingOpen] = useState(false);

  const deleteProjectMutation = useMutation({
    mutationFn: async (projectId: string) => {
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile-building-projects", id] });
      setDeleteProjectTarget(null);
      toast.success("Project deleted");
    },
    onError: (e: any) => toast.error(e.message || "Failed to delete project"),
  });

  const initialTab = (searchParams.get("tab") as TabKey) || "projects";
  const [tab, setTab] = useState<TabKey>(
    ["projects", "works", "updates", "reposts", "supporting", "opportunities"].includes(initialTab) ? initialTab : "projects",
  );

  const [subscribeOpen, setSubscribeOpen] = useState(
    searchParams.get("subscribe") === "1" || searchParams.get("back") === "1",
  );

  useEffect(() => {
    if (searchParams.get("back") === "1" || searchParams.get("subscribe") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("back");
      next.delete("subscribe");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Data ───
  const { data: profile, isLoading, error: profileError } = useQuery({
    queryKey: ["profile", id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_public_profile", { _user_id: id! });
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!id && !isSample,
    retry: 1,
    staleTime: 30_000,
  });

  const { data: connectionStatus } = useQuery({
    queryKey: ["connection-status", user?.id, id],
    queryFn: async () => {
      const { data } = await supabase.from("connections").select("*")
        .or(`and(follower_id.eq.${user!.id},following_id.eq.${id}),and(follower_id.eq.${id},following_id.eq.${user!.id})`);
      return data ?? [];
    },
    enabled: !!user && !!id && !isOwnProfile && !isSample,
  });

  const { data: canManageProfile } = useQuery({
    queryKey: ["can-manage-profile", user?.id, id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("can_manage_profile", { _profile_user_id: id });
      if (error) return false;
      return data === true;
    },
    enabled: !!user && !!id && !isOwnProfile && !isSample,
  });

  const { data: reviewStats } = useQuery({
    queryKey: ["seller-review-stats", id],
    queryFn: async () => {
      const { data } = await supabase.from("reviews").select("rating").eq("seller_id", id!);
      if (!data || data.length === 0) return { avg: 0, count: 0 };
      const avg = data.reduce((sum, r) => sum + r.rating, 0) / data.length;
      return { avg: Math.round(avg * 10) / 10, count: data.length };
    },
    enabled: !!id && !isSample,
  });

  const { data: flowPosts } = useQuery({
    queryKey: ["profile-flow-posts", id],
    queryFn: async () => {
      const { data } = await supabase.from("flow_items")
        .select("id, title, file_url, link_url, category, content_type, description, solana_signature, anchored_at, archived_at, created_at")
        .eq("user_id", id!).order("created_at", { ascending: false }).limit(24);
      return data ?? [];
    },
    enabled: !!id && !isSample,
  });

  // Reposts surfaced on this profile — posts THIS user has reposted from Flow.
  // The flow_reposts row tracks the action; we expand into the original
  // flow_items so the existing PostsGrid renderer works unchanged.
  const { data: repostedPosts } = useQuery({
    queryKey: ["profile-reposts", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("flow_reposts")
        .select(`
          created_at,
          flow_items:flow_item_id (
            id, title, file_url, link_url, category, content_type, description,
            solana_signature, anchored_at, archived_at, created_at, user_id
          )
        `)
        .eq("user_id", id!)
        .order("created_at", { ascending: false })
        .limit(48);
      if (error) throw error;
      return (data ?? [])
        .map((r: any) => r.flow_items)
        .filter(Boolean);
    },
    enabled: !!id && !isSample,
  });

  const { data: buildingProjects } = useQuery({
    queryKey: ["profile-building-projects", id],
    queryFn: async () => {
      const { data } = await supabase.from("projects")
        .select("id, title, description, status, cover_color, cover_image_url, categories, created_at, intake_tier")
        .eq("user_id", id!).order("created_at", { ascending: false }).limit(12);
      return data ?? [];
    },
    enabled: !!id && !isSample,
  });

  // Opportunities — active marketplace listings posted by this user
  const { data: opportunities } = useQuery({
    queryKey: ["profile-opportunities", id],
    queryFn: async () => {
      const { data } = await supabase.from("marketplace_listings")
        .select("id, title, description, category, listing_type, price, currency, credits_price, cover_url, image_url, tags, created_at")
        .eq("user_id", id!).eq("is_active", true)
        .order("created_at", { ascending: false }).limit(24);
      return data ?? [];
    },
    enabled: !!id && !isSample,
  });

  // Announcements count — drives whether the Updates tab is shown to visitors
  const { data: announcementsCount } = useQuery({
    queryKey: ["profile-announcements-count", id],
    queryFn: async () => {
      const { count } = await supabase
        .from("artist_announcements" as any)
        .select("id", { count: "exact", head: true })
        .eq("user_id", id!);
      return count ?? 0;
    },
    enabled: !!id && !isSample,
  });

  // Collaborators for all projects on this profile — one round-trip
  const projectIds = (buildingProjects ?? []).map((p: any) => p.id);
  const { data: projectCollaborators } = useQuery({
    queryKey: ["profile-project-collaborators", projectIds.join(",")],
    enabled: projectIds.length > 0,
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("project_collaborators")
        .select("project_id, user_id")
        .in("project_id", projectIds);
      const userIds = Array.from(new Set((rows ?? []).map((r: any) => r.user_id)));
      const { data: profs } = userIds.length
        ? await supabase
            .from("profiles")
            .select("user_id, display_name, username, avatar_url")
            .in("user_id", userIds)
        : { data: [] as any[] };
      const byUser: Record<string, any> = {};
      (profs ?? []).forEach((p: any) => { byUser[p.user_id] = p; });
      const map: Record<string, any[]> = {};
      (rows ?? []).forEach((row: any) => {
        const list = map[row.project_id] || (map[row.project_id] = []);
        const pr = byUser[row.user_id] || {};
        list.push({
          user_id: row.user_id,
          display_name: pr.display_name,
          username: pr.username,
          avatar_url: pr.avatar_url,
        });
      });
      return map;
    },
  });

  // Priority project + milestones (top of left column)
  const activeProject = (buildingProjects ?? []).find((p: any) => p.status !== "completed") ?? (buildingProjects ?? [])[0];
  const { data: milestones } = useQuery({
    queryKey: ["profile-project-milestones", activeProject?.id],
    queryFn: async () => {
      const { data } = await supabase.from("project_goals")
        .select("id, title, status, position")
        .eq("project_id", activeProject!.id)
        .order("position", { ascending: true });
      return data ?? [];
    },
    enabled: !!activeProject?.id,
  });

  // "Works mostly with" — creators this user follows
  const { data: collaborators } = useQuery({
    queryKey: ["profile-collaborators", id],
    queryFn: async () => {
      const { data: conns } = await supabase.from("connections")
        .select("following_id").eq("follower_id", id!).eq("type", "follow").eq("status", "active").limit(6);
      const ids = (conns ?? []).map((c: any) => c.following_id);
      if (ids.length === 0) return [];
      const { data: people } = await supabase.from("profiles")
        .select("user_id, display_name, username, avatar_url, headline").in("user_id", ids);
      return people ?? [];
    },
    enabled: !!id && !isSample,
  });

  // Owner-only pending inbox count
  const { data: inboxCount } = useQuery({
    queryKey: ["profile-inbox-count", id],
    queryFn: async () => {
      const { count } = await supabase.from("messages").select("id", { count: "exact", head: true })
        .eq("receiver_id", id!).eq("read", false);
      return count ?? 0;
    },
    enabled: !!id && isOwnProfile,
  });

  // ─── Follow logic ───
  const isFollowing = connectionStatus?.some((c: any) => c.follower_id === user?.id && c.following_id === id && c.type === "follow" && c.status === "active");

  const followMutation = useMutation({
    mutationFn: async () => {
      if (isFollowing) {
        await supabase.from("connections").delete().eq("follower_id", user!.id).eq("following_id", id!).eq("type", "follow");
      } else {
        await supabase.from("connections").insert({ follower_id: user!.id, following_id: id!, type: "follow", status: "active" });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["connection-status"] });
      queryClient.invalidateQueries({ queryKey: ["followers-count"] });
      toast.success(isFollowing ? "Unfollowed" : "Following!");
    },
  });

  if (sampleBundle) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] -m-4 md:-m-8 p-4 md:p-8 bg-[#F4F6F7]">
        <div className="space-y-5 max-w-6xl mx-auto">
          <p className="text-xs text-[#231F20]">Sample {sampleBundle.account} profile. Not a real account.</p>
          <ProfileGemHeader
            profile={sampleBundle.profile}
            isOwnProfile={false}
            authedUser={user ? { id: user.id } : { id: "guest" }}
            isFollowing={false}
            onFollow={() => toast.message("Sample profile")}
            onMessage={() => toast.message("Sample profile")}
            onSupport={() => toast.message("Sample profile")}
            onEditProfile={() => undefined}
            onBoost={() => undefined}
            onShareCard={() => toast.message("Sample profile")}
            staticSignals={sampleBundle.signals}
          />
          <UnifiedProfile
            profile={sampleBundle.profile}
            accountType={sampleBundle.account}
            userId="sample"
            isManager={false}
            isOwner={false}
            previewSections={sampleBundle.sections}
          />
        </div>
      </div>
    );
  }

  if (isLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }
  if (!profile) {
    const errored = !!profileError;
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">
          {errored ? "Couldn't load this profile. Please try again." : "Profile not found"}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          {errored && <Button variant="outline" onClick={() => queryClient.invalidateQueries({ queryKey: ["profile", id] })}>Retry</Button>}
          <Button variant="outline" onClick={() => navigate(-1)}>Back</Button>
        </div>
      </div>
    );
  }
  if (!isOwnProfile && profile.is_public === false) {
    const pp = profile as any;
    const displayName = pp.display_name || pp.username || "Creator";
    const initials = displayName.slice(0, 2).toUpperCase();
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="flex flex-col items-center text-center">
          {pp.avatar_url ? (
            <img
              src={pp.avatar_url}
              alt={displayName}
              className="h-28 w-28 rounded-full object-cover ring-2 ring-border"
            />
          ) : (
            <div className="h-28 w-28 rounded-full bg-muted flex items-center justify-center font-display text-2xl text-muted-foreground ring-2 ring-border">
              {initials}
            </div>
          )}
          <h1 className="mt-5 font-display text-2xl font-semibold text-foreground">{displayName}</h1>
          {pp.username && (
            <p className="text-sm text-muted-foreground mt-1">@{pp.username}</p>
          )}
          {pp.bio && (
            <p className="mt-4 text-sm text-foreground/80 leading-relaxed max-w-md">{pp.bio}</p>
          )}

          {user && !isOwnProfile && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => followMutation.mutate()}
                disabled={followMutation.isPending}
                variant={isFollowing ? "outline" : "default"}
              >
                {followMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isFollowing ? (
                  "Requested"
                ) : (
                  "Request to follow"
                )}
              </Button>
              <Button variant="outline" onClick={() => setSubscribeOpen(true)}>
                <Heart className="h-4 w-4 mr-2" /> Support
              </Button>
            </div>
          )}
          {!user && (
            <Button asChild className="mt-6">
              <Link to={`/auth?redirect=/profiles/${id}`}>Sign in to follow</Link>
            </Button>
          )}
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-card/40 backdrop-blur p-8 text-center">
          <EyeOff className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-foreground">This profile is private</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto">
            Works, projects, updates and reposts are hidden. Follow {displayName} to request access — they'll be notified.
          </p>
        </div>

        {subscribeOpen && (
          <SupportFlowSheet
            open={subscribeOpen}
            onOpenChange={setSubscribeOpen}
            creatorId={id!}
            creatorName={displayName}
            creatorUsername={pp.username}
            creatorAvatar={pp.avatar_url}
          />
        )}
      </div>
    );
  }

  const p = profile as any;
  const profileBg = p.profile_background;
  const completedMs = (milestones ?? []).filter((m: any) => m.status === "done" || m.status === "completed").length;
  const totalMs = (milestones ?? []).length;

  const handleTabChange = (next: TabKey) => {
    setTab(next);
    const sp = new URLSearchParams(searchParams);
    sp.set("tab", next);
    setSearchParams(sp, { replace: true });
  };

  const hasReposts = (repostedPosts?.length ?? 0) > 0;
  const hasOpportunities = (opportunities?.length ?? 0) > 0;
  const hasUpdates = isOwnProfile || (announcementsCount ?? 0) > 0;
  const TABS: { key: TabKey; label: string; Icon: any }[] = [
    { key: "works", label: "Works", Icon: ImageIcon },
    { key: "projects", label: "Projects", Icon: FolderKanban },
    ...(hasUpdates
      ? [{ key: "updates" as TabKey, label: "Updates", Icon: Megaphone }]
      : []),
    ...(hasOpportunities
      ? [{ key: "opportunities" as TabKey, label: "Opportunities", Icon: Briefcase }]
      : []),
    { key: "supporting", label: "Supporting", Icon: HeartHandshake },
    // Reposts tab only appears once this user has actually reposted something.
    ...(hasReposts
      ? [{ key: "reposts" as TabKey, label: "Reposts", Icon: Repeat2 }]
      : []),
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] -m-4 md:-m-8 p-4 md:p-8 transition-colors duration-500" style={{ background: profileBg || undefined }}>
      <div className="space-y-5 max-w-6xl mx-auto">

        {/* ─── Header ─── */}
        <ProfileGemHeader
          profile={p}
          isOwnProfile={isOwnProfile}
          authedUser={user ? { id: user.id } : null}
          profileNote={profileNote ?? null}
          isFollowing={!!isFollowing}
          onFollow={() => followMutation.mutate()}
          followPending={followMutation.isPending}
          onMessage={() => navigate(`/messages?to=${id}`)}
          messageDisabled={!messagesOpen(p, !!isFollowing, isOwnProfile)}
          onSupport={() => user ? setSubscribeOpen(true) : navigate("/auth")}
          onEditProfile={() => navigate("/settings")}
          onBoost={() => setBoostOpen(true)}
          onShareCard={() => setShareCardOpen(true)}
          reviewStats={reviewStats}
        />

        {resolveAccountType(p) === "legacy" ? (
          <ProfileBentoCanvas
            userId={id!}
            isOwnProfile={isOwnProfile}
            displayName={p.display_name || p.username || "Creator"}
            onStartProject={() => setStartProjectOpen(true)}
          />
        ) : (
          <UnifiedProfile
            profile={p}
            accountType={resolveAccountType(p) as Exclude<ReturnType<typeof resolveAccountType>, "legacy">}
            userId={id!}
            isManager={isOwnProfile || canManageProfile === true}
            isOwner={isOwnProfile}
            previewSections={null}
            onStartProject={() => setStartProjectOpen(true)}
          />
        )}

        {/* Following link — owner only */}
        {isOwnProfile && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFollowingOpen(true)}
              title="Who you're following"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition"
            >
              <Users className="h-3.5 w-3.5" />
              Following
            </button>
          </div>
        )}

        {/* Sheets / dialogs */}
        {!isOwnProfile && id && (
          <SupportFlowSheet
            open={subscribeOpen}
            onOpenChange={setSubscribeOpen}
            creatorId={id}
            creatorName={p.display_name || p.username || "this artist"}
            creatorAvatar={p.avatar_url}
            creatorUsername={p.username}
          />
        )}
        {id && (
          <ShareCardModal open={shareCardOpen} onOpenChange={setShareCardOpen} creatorId={id} />
        )}
        {isOwnProfile && <BoostProfileSheet open={boostOpen} onOpenChange={setBoostOpen} />}
        <LaunchCoinFlowModal open={launchCoinOpen} onOpenChange={setLaunchCoinOpen} project={null} />
        <StartProjectPicker open={startProjectOpen} onOpenChange={setStartProjectOpen} />
        {isOwnProfile && id && (
          <FollowingDialog open={followingOpen} onOpenChange={setFollowingOpen} userId={id} />
        )}
        <AlertDialog open={!!deleteProjectTarget} onOpenChange={(o) => !o && setDeleteProjectTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete "{deleteProjectTarget?.title}"?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes the project and all its associated data. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteProjectTarget && deleteProjectMutation.mutate(deleteProjectTarget.id)}
              >
                {deleteProjectMutation.isPending ? "Deleting…" : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
          <DialogContent className="max-w-6xl w-[95vw] max-h-[92vh] overflow-y-auto p-0">
            <DialogHeader className="px-6 pt-6 pb-3 border-b border-border/40">
              <DialogTitle className="font-display flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-primary" />
                Book a session with {p.display_name || p.username}
              </DialogTitle>
            </DialogHeader>
            <div className="p-4 sm:p-6">
              <CreatorAvailabilityCalendar creatorId={id!} creatorName={p.display_name || p.username} />
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};


/* ─── PostsGrid ─── */
const PostsGrid = ({
  posts,
  isOwnProfile,
  navigate,
  emptyTitle = "No posts yet",
  emptyDescription = "Use the post button on Discover to drop a work — it'll show up here.",
}: {
  posts: any[];
  isOwnProfile: boolean;
  navigate: (to: string, opts?: any) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) => {
  if (!posts || posts.length === 0) {
    if (isOwnProfile) {
      return (
        <EmptyState
          icon={Sparkles}
          title={emptyTitle}
          description={emptyDescription}
          cta={{ label: "Open post", to: "/discover?post=1", prominent: true }}
          size="sm"
        />
      );
    }
    return <p className="text-xs text-muted-foreground italic">{emptyTitle}.</p>;
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
      {posts.map((post: any) => {
        const cat = (post.category || "").toLowerCase();
        const CatIcon =
          cat.includes("music") || cat.includes("audio") ? Music
          : cat.includes("video") ? Play
          : cat.includes("write") || cat.includes("text") ? FileText
          : cat.includes("link") ? ExternalLink
          : ImageIcon;
        return (
          <div
            key={post.id}
            role="button"
            tabIndex={0}
            onClick={() => navigate(`/flow?item=${post.id}`, { state: { from: location.pathname + location.search + location.hash } })}
            onKeyDown={(e: any) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate(`/flow?item=${post.id}`, { state: { from: location.pathname + location.search + location.hash } });
              }
            }}
            className="group relative aspect-square overflow-hidden bg-muted rounded-md hover:opacity-90 transition-opacity cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40"
            aria-label={post.title || "Open post"}
          >
            <FlowThumbnail
              fileUrl={post.file_url}
              linkUrl={post.link_url}
              title={post.title}
              description={post.description}
              category={post.category}
              hideCaption
              className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            {post.archived_at && (
              <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-white/90 bg-white/10 backdrop-blur-sm rounded-full px-2 py-0.5 border border-white/20">
                  Archived
                </span>
              </div>
            )}
            <div className="absolute top-1.5 left-1.5 h-6 w-6 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
              <CatIcon className="h-3 w-3 text-white" />
            </div>
            {post.solana_signature && (
              <div className="absolute top-1.5 right-1.5">
                <VerifiedIPBadge signature={post.solana_signature} size="xs" showLabel={false} className="shadow-sm" />
              </div>
            )}
            {isOwnProfile && <FlowPostOwnerMenu post={post} />}
          </div>
        );
      })}
    </div>
  );
};

export default ProfileDetailPage;
