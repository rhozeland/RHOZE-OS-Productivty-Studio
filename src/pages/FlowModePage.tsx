import { useAuthGate } from "@/components/AuthGateDialog";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminCheck } from "@/hooks/useAdminCheck";
import { Button } from "@/components/ui/button";
import {
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Maximize2,
  Plus,
  Check,
  Upload,
  Settings2,
  Sparkles,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Palette,
  Music,
  Camera,
  Video,
  PenLine,
  Link as LinkIcon,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { motion, AnimatePresence, useMotionValue, useTransform, PanInfo } from "framer-motion";
import { SelectPill } from "@/components/motion/Tactile";
import { toast } from "sonner";
import { playSwipeSound } from "@/lib/swipe-sound";
import FlowCard from "@/components/flow/FlowCard";
import FlowCardBackground from "@/components/flow/FlowCardBackground";
import FlowShareDialog from "@/components/flow/FlowShareDialog";
import FlowCommentSheet from "@/components/flow/FlowCommentSheet";
import LinkPreviewCard from "@/components/flow/LinkPreviewCard";
import MediaLinkPreview from "@/components/flow/MediaLinkPreview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { loadFlowFeed } from "@/lib/flow-feed";
import {
  resolvePeekTarget,
  mergeDeepLinkProfile,
  mergeDeepLinkIntoFeed,
  resolveDeepLinkSelection,
  resolveDisplayedFlowIndex,
  normalizeLoopedIndex,
  shouldRepinDeepLink,
} from "@/lib/flow-navigation";
import { computeContentHash } from "@/lib/content-hash";
import FlowCreatorPeek from "@/components/flow/FlowCreatorPeek";
import FlowGuestCTA from "@/components/flow/FlowGuestCTA";
import SignUpToPostPrompt from "@/components/flow/SignUpToPostPrompt";
import FlowFeedErrorState from "@/components/flow/FlowFeedErrorState";
import FlowSurfaceGrid from "@/components/flow/FlowSurfaceGrid";
import {
  useHireRows,
  type ConnectRow,
} from "@/components/connect/useConnectRows";
import { useFlowCoinsByCreator } from "@/hooks/useFlowCoinsByWork";
import { awardEngagementReward } from "@/lib/award-engagement-reward";

// v11 Pillar 7 — Share to Flow collapsed to 3 vibes: music · video · photo.
// "Design" and "Writing" removed (visuals can still be uploaded under photo
// or layered onto music). Default vibe = music.
const CATEGORIES = ["music", "video", "photo"];

const CATEGORY_ICONS: Record<string, { Icon: typeof Palette; label: string; tint: string }> = {
  music: { Icon: Music, label: "Music", tint: "from-brand-pink/20 to-indigo-500/20 text-brand-pink" },
  video: { Icon: Video, label: "Video", tint: "from-rose-500/20 to-red-500/20 text-rose-500" },
  photo: { Icon: Camera, label: "Photo", tint: "from-amber-500/20 to-orange-500/20 text-amber-500" },
};

const CATEGORY_UPLOAD_HINTS: Record<string, { accept: string; hint: string; linkPlaceholder: string }> = {
  music: { accept: "audio/*,.mp3,.wav,.flac,.aac", hint: "Drop an audio file", linkPlaceholder: "Or paste Spotify, Apple Music, or SoundCloud link" },
  video: { accept: "video/*,.mp4,.mov,.webm", hint: "Drop a video file", linkPlaceholder: "Or paste a YouTube or Vimeo link" },
  photo: { accept: "image/*,.raw,.cr2,.nef", hint: "Drop a photo", linkPlaceholder: "Or paste an Instagram or Pinterest link" },
};


type FlowModePageProps = {
  embedded?: boolean;
};

const FlowModePage = ({ embedded = false }: FlowModePageProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { requireAuth } = useAuthGate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin } = useAdminCheck();
  const queryClient = useQueryClient();
  const requestedFlowItemId = searchParams.get("item");
  const [calibrated, setCalibrated] = useState(false);
  const [showIdleHints, setShowIdleHints] = useState(false);
  const [showTutorialOverlay, setShowTutorialOverlay] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tutorialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flowContentRef = useRef<HTMLDivElement | null>(null);
  // Surface chip filter — drives the centered chip row above the deck.
  // Surfaces narrowed v11.x: only "all" + "creators" remain. Listings/Events/Spaces
  // pulled from Flow — those live on Discover/Market now.
  type SurfaceFilter = "all" | "creators";
  const [surfaceFilter, setSurfaceFilter] = useState<SurfaceFilter>("all");
  // Categories currently driving the feed sort. When `feedScope === "all"`, this
  // is the full CATEGORIES list (no preference applied → pure global feed).
  // When `feedScope === "preferred"`, this reflects the user's saved picks.
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  // Remembers the user's calibrated picks even while they're previewing "All",
  // so flipping back to "For You" restores their preferences without re-prompting.
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [feedScope, setFeedScope] = useState<"all" | "preferred">("preferred");

  // When Flow is launched from a Project (Tools → Open Flow), pre-apply the
  // project's categories as a one-shot scope so the user lands inside a
  // relevant slice instead of the global feed.
  useEffect(() => {
    const raw = searchParams.get("tags");
    if (!raw) return;
    const tags = raw.split(",").map((t) => t.trim()).filter(Boolean);
    if (tags.length === 0) return;
    setSelectedCategories(tags);
    setFeedScope("preferred");
    toast.message(`Flow scoped to ${tags.slice(0, 3).join(", ")}`, {
      description: "Showing items tagged like your project.",
    });
    // intentionally only on first read of the param
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Locked `true` for ~SCOPE_TRANSITION_MS after a scope flip so the fade
  // overlay shows even when React Query resolves from cache instantly.
  // Without this, switching to a previously-loaded scope would just snap
  // and users wouldn't see that anything refreshed.
  const SCOPE_TRANSITION_MS = 500;
  const [scopeSwitching, setScopeSwitching] = useState(false);
  const scopeSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Per-scope browse scroll memory. Keyed by scope so toggling back to a
  // previously-visited scope returns the user to where they were, while a
  // fresh scope (no saved entry) starts at the top of the new feed.
  const browseScrollByScopeRef = useRef<Record<"all" | "preferred", number>>({
    all: 0,
    preferred: 0,
  });
  // Track whether each scope has been visited at least once. Without this
  // we couldn't distinguish "saved 0 because user was at the top" from
  // "never visited yet" — both would be 0 and we'd always restore.
  const browseScopeVisitedRef = useRef<Record<"all" | "preferred", boolean>>({
    all: false,
    preferred: false,
  });
  // Per-scope swipe cursor memory. Mirrors the browse scroll memory so a
  // quick scope toggle returns the user to the exact card they were on
  // instead of resetting to card #0 and discarding their position.
  const swipeIndexByScopeRef = useRef<Record<"all" | "preferred", number>>({
    all: 0,
    preferred: 0,
  });
  const swipeScopeVisitedRef = useRef<Record<"all" | "preferred", boolean>>({
    all: false,
    preferred: false,
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  // Heart-burst overlay (gamified like feedback). Re-keyed each tap so the
  // animation replays even on rapid double-taps.
  const [heartBurst, setHeartBurst] = useState<{ key: number; itemId: string } | null>(null);
  const [expandedCard, setExpandedCard] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const advancingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  // Open the Share-to-Flow composer when navigated to with ?share=1
  // (used by the dock "+" button and PostMenuButton's "Post Work" option).
  // Optionally accept ?vibe=music|video|photo to pre-select the upload vibe.
  useEffect(() => {
    if (searchParams.get("share") === "1") {
      setAddOpen(true);
      const vibe = searchParams.get("vibe");
      if (vibe && CATEGORIES.includes(vibe)) setNewCategory(vibe);
      const next = new URLSearchParams(searchParams);
      next.delete("share");
      next.delete("vibe");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const [viewMode, setViewMode] = useState<"swipe" | "browse">(
    searchParams.get("view") === "browse" ? "browse" : "swipe",
  );
  useEffect(() => {
    const nextView = searchParams.get("view") === "browse" ? "browse" : "swipe";
    setViewMode((current) => (current === nextView ? current : nextView));
  }, [searchParams]);
  const [commentSheetOpen, setCommentSheetOpen] = useState(false);
  const [commentItem, setCommentItem] = useState<any>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareItem, setShareItem] = useState<any>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState("music");
  const [newLink, setNewLink] = useState("");
  const [newFile, setNewFile] = useState<File | null>(null); // legacy single-file (unused, kept for type-stability if any)
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  // Multi-file upload state — each file tracks its own progress, xhr, and error.
  // `contentHash` is the SHA-256 of the file bytes computed in the browser
  // immediately after acceptance. It's the foundation of every Flow item's
  // Verified-IP lifecycle (Fingerprinted → Pending review → Verified) and
  // gets persisted onto the resulting `flow_items` row.
  type PendingFile = {
    id: string;
    file: File;
    previewUrl: string;
    status: "ready" | "uploading" | "stalled" | "done" | "error";
    progress: number;
    error: string | null;
    uploadedUrl: string | null;
    contentHash: string | null;
    hashing: boolean;
  };
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  // Map of file id → in-flight XHR + watchdog refs (kept outside state to avoid re-renders).
  const xhrMapRef = useRef<Map<string, XMLHttpRequest>>(new Map());
  const stallTimerMapRef = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());
  const hardTimeoutMapRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastProgressMapRef = useRef<Map<string, number>>(new Map());
  // Aggregate publish state used by the action button + confirm step.
  const [publishingIndex, setPublishingIndex] = useState<{ current: number; total: number } | null>(null);

  // Legacy single-upload state retained only for safe cleanup of old refs (no longer rendered).
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState<"idle" | "uploading" | "saving" | "stalled" | "error">("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProgressAtRef = useRef<number>(0);
  const [newCreatorName, setNewCreatorName] = useState("");
  const [shareStep, setShareStep] = useState<"pick" | "caption" | "confirm">("pick");
  const [showLinkField, setShowLinkField] = useState(false);
  // v11 Pillar 8 — IG-style polish for Share-to-Flow.
  // Free-text collaborators (comma- or space-separated handles). Appended to
  // the post description on publish as a "with @handle" footer line.
  const [collaborators, setCollaborators] = useState("");
  // Optional Verified-IP request — when on, the row publishes with
  // verification_status='pending' instead of 'none' so it lands in the admin
  // queue and earns the on-chain anchor once approved.
  const [requestVerify, setRequestVerify] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const CAPTION_LIMIT = 240;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    const saved = localStorage.getItem("flow-sound-enabled");
    return saved !== null ? saved === "true" : true;
  });
  const [swipeMap] = useState({
    up: "profile",
    down: "comment",
    left: "dislike",
    right: "skip",
  });
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekCreatorId, setPeekCreatorId] = useState<string | null>(null);
  const [peekInitial, setPeekInitial] = useState<{ display_name?: string | null; avatar_url?: string | null } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Validate one file against the current category's accept rules. Returns null if OK,
  // otherwise a human-readable reason.
  const validateAgainstCategory = (file: File): string | null => {
    const acceptStr = CATEGORY_UPLOAD_HINTS[newCategory]?.accept || "*/*";
    const accepts = acceptStr.split(",").map((s) => s.trim()).filter(Boolean);
    const fileName = file.name.toLowerCase();
    const fileType = (file.type || "").toLowerCase();
    const matches = accepts.some((rule) => {
      if (rule === "*/*") return true;
      if (rule.startsWith(".")) return fileName.endsWith(rule.toLowerCase());
      if (rule.endsWith("/*")) return fileType.startsWith(rule.slice(0, -1).toLowerCase());
      return fileType === rule.toLowerCase();
    });
    return matches
      ? null
      : `${file.name}: type not allowed for ${newCategory}. Try: ${CATEGORY_UPLOAD_HINTS[newCategory]?.hint}`;
  };

  // Add files to the pending list. Invalid files surface a single combined error message
  // (older error is replaced) but do not block previously-validated entries.
  const addPendingFiles = (incoming: FileList | File[] | null | undefined) => {
    if (!incoming) return;
    const arr = Array.from(incoming as ArrayLike<File>);
    if (arr.length === 0) return;
    const accepted: PendingFile[] = [];
    const rejections: string[] = [];
    for (const file of arr) {
      const reason = validateAgainstCategory(file);
      if (reason) {
        rejections.push(reason);
        continue;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "ready",
        progress: 0,
        error: null,
        uploadedUrl: null,
        contentHash: null,
        hashing: true,
      });
    }
    if (accepted.length) {
      setPendingFiles((prev) => [...prev, ...accepted]);
      // Fingerprint each accepted file in parallel. Hashing happens in the
      // browser via Web Crypto and finishes long before most uploads, so by
      // the time the user hits Publish the SHA-256 is ready to embed in the
      // flow_items row. Failures degrade gracefully — the upload still
      // succeeds, the row just won't carry a hash and can be re-fingerprinted
      // later via the verification flow.
      for (const pf of accepted) {
        computeContentHash(pf.file)
          .then((hash) => patchPendingFile(pf.id, { contentHash: hash, hashing: false }))
          .catch(() => patchPendingFile(pf.id, { contentHash: null, hashing: false }));
      }
    }
    if (rejections.length) {
      setFileError(rejections.length === 1 ? rejections[0] : `${rejections.length} files rejected. ${rejections[0]}`);
    } else {
      setFileError(null);
    }
  };

  // Legacy single-file selector kept for backward-compat call sites; routes through addPendingFiles.
  const selectFile = (file: File | null | undefined) => {
    if (!file) return;
    addPendingFiles([file]);
  };

  // Remove a pending file: abort any in-flight xhr, revoke its blob URL, drop from list.
  const removePendingFile = (id: string) => {
    const xhr = xhrMapRef.current.get(id);
    if (xhr) { try { xhr.abort(); } catch { } xhrMapRef.current.delete(id); }
    const stall = stallTimerMapRef.current.get(id);
    if (stall) { clearInterval(stall); stallTimerMapRef.current.delete(id); }
    const hard = hardTimeoutMapRef.current.get(id);
    if (hard) { clearTimeout(hard); hardTimeoutMapRef.current.delete(id); }
    lastProgressMapRef.current.delete(id);
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) { try { URL.revokeObjectURL(target.previewUrl); } catch { } }
      return prev.filter((p) => p.id !== id);
    });
  };

  // Reset everything related to the current pending file batch (used on dialog close & after success).
  const resetPendingFiles = () => {
    pendingFiles.forEach((p) => { try { URL.revokeObjectURL(p.previewUrl); } catch { } });
    xhrMapRef.current.forEach((xhr) => { try { xhr.abort(); } catch { } });
    xhrMapRef.current.clear();
    stallTimerMapRef.current.forEach((t) => clearInterval(t));
    stallTimerMapRef.current.clear();
    hardTimeoutMapRef.current.forEach((t) => clearTimeout(t));
    hardTimeoutMapRef.current.clear();
    lastProgressMapRef.current.clear();
    setPendingFiles([]);
    setFileError(null);
    setPublishingIndex(null);
  };

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateZ = useTransform(x, [-200, 200], [-8, 8]);
  const cardOpacity = useTransform(x, [-200, -100, 0, 100, 200], [0.8, 0.95, 1, 0.95, 0.8]);
  const cardScale = useTransform(
    x,
    [-200, -100, 0, 100, 200],
    [0.97, 0.99, 1, 0.99, 0.97]
  );
  const shadowIntensity = useTransform(
    x,
    [-150, 0, 150],
    ["0 8px 30px -8px hsl(var(--foreground) / 0.15)", "0 20px 40px -12px hsl(var(--foreground) / 0.08)", "0 8px 30px -8px hsl(var(--foreground) / 0.15)"]
  );

  // Load calibration & check if tutorial was seen.
  // Use a stable key for guests so the global feed renders without a user.id.
  const calibrationKey = user?.id ?? "guest";

  // Persist Flow preferences to the user profile when signed in. localStorage
  // is also written so we have a fast cache and a graceful fallback for guests
  // and offline scenarios. Failures are swallowed — the local copy is the
  // source of truth at runtime; the DB sync is best-effort.
  const persistFlowPrefs = useCallback(
    async (next: { scope?: "all" | "preferred"; preferred?: string[] }) => {
      if (next.scope !== undefined) {
        localStorage.setItem(`flow-scope-${calibrationKey}`, next.scope);
      }
      if (next.preferred !== undefined) {
        localStorage.setItem(
          `flow-calibrated-${calibrationKey}`,
          JSON.stringify(next.preferred),
        );
      }
      if (!user?.id) return;
      const patch: { flow_feed_scope?: string; flow_preferred_categories?: string[] } = {};
      if (next.scope !== undefined) patch.flow_feed_scope = next.scope;
      if (next.preferred !== undefined) patch.flow_preferred_categories = next.preferred;
      if (Object.keys(patch).length === 0) return;
      try {
        if (next.scope !== undefined) {
          await supabase
            .from("profiles")
            .update({ flow_feed_scope: next.scope })
            .eq("user_id", user.id);
        }
        if (next.preferred !== undefined) {
          await supabase
            .from("profiles")
            .update({ flow_preferred_categories: next.preferred })
            .eq("user_id", user.id);
        }
      } catch {
        // Silent — local cache already updated.
      }
    },
    [calibrationKey, user?.id],
  );

  useEffect(() => {
    let cancelled = false;

    const applyPrefs = (
      prefs: string[] | null,
      scope: "all" | "preferred" | null,
      hasAnySaved: boolean,
    ) => {
      if (cancelled) return;
      if (hasAnySaved) {
        const finalPrefs = prefs && prefs.length > 0 ? prefs : CATEGORIES;
        const finalScope = scope ?? "preferred";
        setCalibrated(true);
        setPreferredCategories(finalPrefs);
        setFeedScope(finalScope);
        setSelectedCategories(finalScope === "all" ? CATEGORIES : finalPrefs);

        // v10.3 — always show the swipe tutorial on Flow entry. Users
        // expanding into Flow from Discover get an immediate refresher
        // on the gesture grammar; tap-to-dismiss handles itself.
        setShowTutorialOverlay(true);

      } else if (!user) {
        // Guests skip calibration entirely — show the full global feed immediately.
        setPreferredCategories(CATEGORIES);
        setSelectedCategories(CATEGORIES);
        setFeedScope("all");
        setCalibrated(true);
      }
    };

    // Deep-link bypass: if the URL has ?item=<id>, the user is arriving from
    // a Discover tile (or shared link) expecting to land on a specific card.
    // Skip the calibration gate entirely so the swipe deck is interactive on
    // arrival; preferences fall back to "all" categories.
    if (requestedFlowItemId) {
      setPreferredCategories(CATEGORIES);
      setSelectedCategories(CATEGORIES);
      setFeedScope("all");
      setCalibrated(true);
      // v10.3 — show tutorial on deep-link entry too.
      setShowTutorialOverlay(true);
      return () => {
        cancelled = true;
        if (tutorialTimerRef.current) clearTimeout(tutorialTimerRef.current);
      };
    }


    // Read local cache first so the UI hydrates without waiting on the network.
    const cachedRaw = localStorage.getItem(`flow-calibrated-${calibrationKey}`);
    const cachedScope = localStorage.getItem(`flow-scope-${calibrationKey}`) as
      | "all"
      | "preferred"
      | null;
    let cachedPrefs: string[] | null = null;
    if (cachedRaw) {
      try { cachedPrefs = JSON.parse(cachedRaw); } catch { cachedPrefs = null; }
    }
    applyPrefs(cachedPrefs, cachedScope, !!cachedRaw);

    // For signed-in users, treat the profile row as the source of truth and
    // reconcile if it disagrees with the local cache. Also back-fills the
    // profile from the cache the first time after this feature ships.
    if (user?.id) {
      (async () => {
        const { data, error } = await supabase
          .from("profiles")
          .select("flow_feed_scope, flow_preferred_categories")
          .eq("user_id", user.id)
          .maybeSingle();
        if (cancelled || error) return;
        const dbScope = (data?.flow_feed_scope as "all" | "preferred" | null) ?? null;
        const dbPrefs = (data?.flow_preferred_categories as string[] | null) ?? null;
        const hasDbValue = dbScope !== null || (dbPrefs && dbPrefs.length > 0);

        if (hasDbValue) {
          applyPrefs(dbPrefs, dbScope, true);
          // Refresh the local cache so it stays consistent with the profile.
          if (dbPrefs) localStorage.setItem(`flow-calibrated-${calibrationKey}`, JSON.stringify(dbPrefs));
          if (dbScope) localStorage.setItem(`flow-scope-${calibrationKey}`, dbScope);
        } else if (cachedPrefs || cachedScope) {
          // First sign-in after this rolls out — promote the local cache to
          // the profile so other devices pick it up.
          await persistFlowPrefs({
            scope: cachedScope ?? undefined,
            preferred: cachedPrefs ?? undefined,
          });
        }
      })();
    }

    return () => {
      cancelled = true;
      if (tutorialTimerRef.current) clearTimeout(tutorialTimerRef.current);
    };
  }, [user, calibrationKey, persistFlowPrefs, requestedFlowItemId]);

  const {
    data: flowItems,
    isFetching: flowItemsFetching,
    isError: flowItemsIsError,
    error: flowItemsError,
    refetch: refetchFlowItems,
  } = useQuery({
    queryKey: ["flow-items", feedScope, selectedCategories],
    // Flow Mode is a global feed — see `loadFlowFeed` for the contract
    // (multi-creator visibility, soft-sort, guest-safe attribution).
    //
    // `feedScope` is part of the queryKey so toggling between "all" and
    // "preferred" produces a *separate* cache entry instead of mutating the
    // current array in place. Combined with the `placeholderData: undefined`
    // default, this guarantees the swipe view never shows a card from the
    // previous scope while the new feed is loading.
    queryFn: () => loadFlowFeed(supabase, feedScope === "all" ? [] : selectedCategories),
    enabled: calibrated,
    // Keep retries low so a hard failure surfaces the friendly error UI
    // promptly instead of spinning silently for tens of seconds.
    retry: 1,
  });

  // Note: Smartboards query removed — Flow no longer saves to boards.
  // Saves are replaced by Likes (per-item heart) and Comments (sheet).

  // Engagement counts (likes + comments) and per-user liked set are
  // computed below, after `allItems` is declared. See `engagement` query.

  const interact = useMutation({
    mutationFn: async ({ itemId, action, smartboardId, unlike }: { itemId: string; action: string; smartboardId?: string; unlike?: boolean }) => {
      if (action === "like" && unlike) {
        const { error } = await supabase
          .from("flow_interactions")
          .delete()
          .eq("user_id", user!.id)
          .eq("flow_item_id", itemId)
          .eq("action", "like");
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from("flow_interactions").upsert({
        user_id: user!.id,
        flow_item_id: itemId,
        action,
        smartboard_id: smartboardId || null,
      }, { onConflict: "user_id,flow_item_id" });
      if (error) throw error;
    },
    onMutate: async ({ itemId, action, unlike }) => {
      if (action !== "like") return;
      // Optimistic engagement update so the heart fills and count moves
      // immediately under the user's thumb.
      const keys = queryClient.getQueryCache().findAll({ queryKey: ["flow-engagement"] });
      keys.forEach((q) => {
        const prev: any = q.state.data;
        if (!prev) return;
        const liked = new Set(prev.liked);
        const likes = new Map(prev.likes);
        const cur = (likes.get(itemId) as number) ?? 0;
        if (unlike) {
          liked.delete(itemId);
          likes.set(itemId, Math.max(0, cur - 1));
        } else {
          liked.add(itemId);
          likes.set(itemId, cur + 1);
        }
        queryClient.setQueryData(q.queryKey, { ...prev, liked, likes });
      });
    },
    onSettled: (_d, _e, vars) => {
      if (vars?.action === "like") {
        queryClient.invalidateQueries({ queryKey: ["flow-engagement"] });
      }
    },
  });

  const deleteFlowItem = useMutation({
    mutationFn: async (itemId: string) => {
      let query = supabase.from("flow_items").delete().eq("id", itemId);
      if (!isAdmin) query = query.eq("user_id", user!.id);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["flow-items"] });
      toast.success("Deleted");
    },
    onError: (e: any) => toast.error(e.message),
  });

  // Cleanup any in-flight upload trackers
  const clearUploadTimers = () => {
    if (stallTimerRef.current) { clearInterval(stallTimerRef.current); stallTimerRef.current = null; }
    if (hardTimeoutRef.current) { clearTimeout(hardTimeoutRef.current); hardTimeoutRef.current = null; }
  };

  // Cancel every in-flight per-file upload + clear watchdogs. Used on dialog close.
  const cancelUpload = () => {
    xhrMapRef.current.forEach((xhr) => { try { xhr.abort(); } catch { } });
    xhrMapRef.current.clear();
    stallTimerMapRef.current.forEach((t) => clearInterval(t));
    stallTimerMapRef.current.clear();
    hardTimeoutMapRef.current.forEach((t) => clearTimeout(t));
    hardTimeoutMapRef.current.clear();
    lastProgressMapRef.current.clear();
    // Mark any in-flight files as cancelled (visually).
    setPendingFiles((prev) =>
      prev.map((f) =>
        f.status === "uploading" || f.status === "stalled"
          ? { ...f, status: "ready", progress: 0 }
          : f,
      ),
    );
    setPublishingIndex(null);
    // Legacy single-upload cleanup (defensive — UI no longer uses it).
    if (xhrRef.current) { try { xhrRef.current.abort(); } catch { } xhrRef.current = null; }
    clearUploadTimers();
    setUploadStage("idle");
    setUploadProgress(0);
    setUploadError(null);
  };

  // Helper: patch a single pending file by id without touching others.
  const patchPendingFile = (id: string, patch: Partial<PendingFile>) => {
    setPendingFiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  // Upload one pending file with real progress/stall/timeout tracking.
  // Updates `pendingFiles[id]` directly. Resolves with the public URL.
  const uploadPendingFile = (pf: PendingFile, path: string): Promise<string> => {
    const upload = async (): Promise<string> => {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        patchPendingFile(pf.id, { status: "error", error: "Not authenticated" });
        throw new Error("Not authenticated");
      }

      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const url = `${supabaseUrl}/storage/v1/object/flow-uploads/${encodeURI(path)}`;
      const xhr = new XMLHttpRequest();
      xhrMapRef.current.set(pf.id, xhr);

      const STALL_MS = 15000;
      const HARD_TIMEOUT_MS = 120000;

      lastProgressMapRef.current.set(pf.id, Date.now());
      patchPendingFile(pf.id, { status: "uploading", progress: 0, error: null });

      return new Promise<string>((resolve, reject) => {
        const stallTimer = setInterval(() => {
          const last = lastProgressMapRef.current.get(pf.id) || Date.now();
          if (Date.now() - last > STALL_MS) {
            patchPendingFile(pf.id, { status: "stalled" });
          }
        }, 1000);
        stallTimerMapRef.current.set(pf.id, stallTimer);

        const hardTimer = setTimeout(() => {
          try {
            xhr.abort();
          } catch { }
          clearInterval(stallTimer);
          stallTimerMapRef.current.delete(pf.id);
          hardTimeoutMapRef.current.delete(pf.id);
          patchPendingFile(pf.id, {
            status: "error",
            error: "Upload timed out. Check your connection.",
          });
          reject(new Error("Upload timed out"));
        }, HARD_TIMEOUT_MS);
        hardTimeoutMapRef.current.set(pf.id, hardTimer);

        const cleanupTimers = () => {
          clearInterval(stallTimer);
          clearTimeout(hardTimer);
          stallTimerMapRef.current.delete(pf.id);
          hardTimeoutMapRef.current.delete(pf.id);
          xhrMapRef.current.delete(pf.id);
        };

        xhr.upload.onprogress = (evt) => {
          if (!evt.lengthComputable) return;
          lastProgressMapRef.current.set(pf.id, Date.now());
          const pct = Math.round((evt.loaded / evt.total) * 100);

          // Recover from stalled if data started flowing again.
          setPendingFiles((prev) =>
            prev.map((p) =>
              p.id === pf.id
                ? {
                  ...p,
                  progress: pct,
                  status: p.status === "stalled" ? "uploading" : p.status,
                }
                : p,
            ),
          );
        };

        xhr.onload = () => {
          cleanupTimers();

          if (xhr.status >= 200 && xhr.status < 300) {
            const { data: urlData } = supabase.storage
              .from("flow-uploads")
              .getPublicUrl(path);

            patchPendingFile(pf.id, {
              status: "done",
              progress: 100,
              uploadedUrl: urlData.publicUrl,
              error: null,
            });
            resolve(urlData.publicUrl);
          } else {
            let msg = `Upload failed (${xhr.status})`;

            try {
              const body = JSON.parse(xhr.responseText);
              if (body?.message) msg = body.message;
            } catch { }

            patchPendingFile(pf.id, { status: "error", error: msg });
            reject(new Error(msg));
          }
        };

        xhr.onerror = () => {
          cleanupTimers();
          patchPendingFile(pf.id, {
            status: "error",
            error: "Network error during upload.",
          });
          reject(new Error("Network error"));
        };

        xhr.onabort = () => {
          cleanupTimers();
          // Don't overwrite a status the caller may have set; just resolve as cancelled.
          reject(new Error("Upload cancelled"));
        };

        xhr.open("POST", url, true);
        xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
        xhr.setRequestHeader(
          "apikey",
          import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        );
        xhr.setRequestHeader("x-upsert", "false");

        if (pf.file.type) {
          xhr.setRequestHeader("Content-Type", pf.file.type);
        }

        xhr.send(pf.file);
      });
    };

    return upload();
  };

  // Retry a single failed/cancelled file. Independent of the publish loop so the user
  // can re-upload before the final publish step.
  const retryPendingFile = async (id: string) => {
    const target = pendingFiles.find((p) => p.id === id);
    if (!target) return;
    const ext = target.file.name.split(".").pop();
    const path = `${user!.id}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    try {
      await uploadPendingFile(target, path);
    } catch {
      // Error already captured into pendingFiles state by uploadPendingFile.
    }
  };

  const createFlowItem = useMutation({
    mutationFn: async () => {
      // Upload any pending files that haven't completed yet (sequential to keep the UI
      // honest about progress and to avoid hammering Storage).
      const filesToProcess = pendingFiles;
      const total = filesToProcess.length;

      for (let i = 0; i < filesToProcess.length; i++) {
        const pf = filesToProcess[i];
        setPublishingIndex({ current: i + 1, total: Math.max(total, 1) });
        if (!pf.uploadedUrl) {
          const ext = pf.file.name.split(".").pop();
          const path = `${user!.id}/${Date.now()}-${i}.${ext}`;
          try {
            await uploadPendingFile(pf, path);
          } catch (err: any) {
            // Surface the failing file by name so the user knows which row to retry.
            throw new Error(`${pf.file.name}: ${err?.message || "upload failed"}`);
          }
        }
      }

      setPublishingIndex(null);
      // Re-read latest pendingFiles via a functional setter trick (state may have been
      // mutated by uploadPendingFile callbacks). Capture from xhrMap-aware closure:
      const latest = await new Promise<PendingFile[]>((res) => {
        setPendingFiles((cur) => { res(cur); return cur; });
      });

      // Build one flow_items row per file. If there are no files, still publish a single
      // row carrying just the link/text content (preserves prior behavior).
      // Append collaborator @mentions to the description as a "with" footer.
      // Pure frontend until we ship a proper collaborators table — keeps the
      // attribution visible on the card without a schema change.
      const collabHandles = collaborators
        .split(/[\s,]+/)
        .map((h) => h.trim().replace(/^@+/, ""))
        .filter(Boolean)
        .slice(0, 5);
      const collabFooter = collabHandles.length
        ? `\n\nwith ${collabHandles.map((h) => `@${h}`).join(" ")}`
        : "";

      const baseRow = {
        user_id: user!.id,
        title: newTitle,
        description: newDesc ? `${newDesc}${collabFooter}` : (collabFooter ? collabFooter.trim() : null),
        category: newCategory,
        link_url: newLink || null,
        creator_name: newCreatorName || null,
        // Opt-in Verified-IP submission. Rows with content_hash + 'pending'
        // status land in the admin verification queue; non-opted rows stay
        // 'none' and only carry the local fingerprint.
        verification_status: requestVerify ? "pending" : "none",
      };

      const rows = latest.length === 0
        ? [{ ...baseRow, file_url: null, content_type: newLink ? "link" : "text", content_hash: null }]
        : latest.map((pf) => ({
          ...baseRow,
          file_url: pf.uploadedUrl,
          content_type: pf.file.type.startsWith("image")
            ? "image"
            : pf.file.type.startsWith("video")
              ? "video"
              : pf.file.type.startsWith("audio")
                ? "audio"
                : "file",
          // SHA-256 fingerprint computed during acceptance. Will usually be
          // ready by the time we publish; if hashing failed (rare) we still
          // ship the row and let the creator request verification later.
          content_hash: pf.contentHash,
        }));

      const { data: inserted, error } = await supabase.from("flow_items").insert(rows as any).select("id");
      if (error) throw error;
      return inserted ?? [];
    },
    onSuccess: async (inserted) => {
      queryClient.invalidateQueries({ queryKey: ["flow-items"] });
      const count = pendingFiles.length;

      // Reward: 1 $RHOZE per share (capped at 5/day server-side).
      let earned = 0;
      try {
        for (const row of inserted as Array<{ id: string }>) {
          const r = await awardEngagementReward({
            userId: user!.id,
            action: "post_flow_item",
            referenceId: row.id,
            description: "Shared a post to Flow",
          });
          if (r.status === "awarded") earned += r.amount;
        }
      } catch {
        // Reward is best-effort; never block the share UX.
      }

      // Celebrate inside the dialog before closing — gives the post a moment.
      setCelebrating(true);
      const base = count > 1 ? `Shared ${count} items to Flow!` : "Shared to Flow!";
      toast.success(earned > 0 ? `${base} +${earned} $RHOZE` : base);

      window.setTimeout(() => {
        setAddOpen(false);
        setNewTitle("");
        setNewDesc("");
        setNewLink("");
        setNewCreatorName("");
        setShowLinkField(false);
        setCollaborators("");
        setRequestVerify(false);
        setShareStep("pick");
        setCelebrating(false);
        resetPendingFiles();
      }, 1700);
    },
    onError: (e: any) => {
      setPublishingIndex(null);
      if (e?.message !== "Upload cancelled") {
        toast.error(e?.message || "Failed to share");
      }
    },
  });


  // Cleanup on unmount
  useEffect(() => {
    return () => { cancelUpload(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // All items — loop through them endlessly. While the feed is refetching
  // after a scope toggle, treat the list as empty so the swipe view doesn't
  // briefly render a card from the previous scope (which would "mix" the
  // sequence the user sees). The skeleton/empty state below renders instead.
  const rawBaseItems = flowItemsFetching ? [] : flowItems ?? [];
  // Surface filter — driven by the centered chip row above the deck.
  //   • "all"       → the raw flow feed (creator works)
  //   • "creators"  → hire/services rows mapped into FlowCard shape
  // For non-"all" filters we feed mapped Connect rows into the SAME swipe
  // deck so the UI stays identical — only the underlying items change.
  const hireRowsQ = useHireRows(surfaceFilter === "creators");

  // Map a ConnectRow into the minimal flow_items-compatible shape FlowCard
  // consumes. Cover image → file_url (rendered via the image branch); detail
  // page → link_url so the existing "Open" affordances jump to the source.
  const connectRowToFlowItem = useCallback((r: ConnectRow) => ({
    id: `${r.kind}-${r.id}`,
    user_id: r.ownerId ?? null,
    creator_name: r.ownerName ?? null,
    profiles: r.ownerId
      ? { display_name: r.ownerName ?? null, avatar_url: r.ownerAvatar ?? null }
      : null,
    title: r.title,
    description: r.subtitle ?? r.description ?? r.priceLabel ?? r.metaLabel ?? null,
    file_url: r.coverUrl ?? null,
    link_url: r.detailHref,
    content_type: "image" as const,
    category: "design" as const,
    tags: [r.kind],
    verification_status: null,
    created_at: new Date().toISOString(),
    likes_count: 0,
    comments_count: 0,
  }), []);

  const baseItems = (() => {
    if (surfaceFilter === "all") return rawBaseItems;
    const src: ConnectRow[] = surfaceFilter === "creators" ? (hireRowsQ.data ?? []) : [];
    return src.map(connectRowToFlowItem);
  })();

  // Deep-link fallback: when ?item=<id> points to an item that's outside the
  // current feed (different category, hidden by RLS, etc.), fetch it directly
  // and prepend it so the user lands on the card they actually clicked.
  const deepLinkId = requestedFlowItemId;
  const inFeed = deepLinkId ? baseItems.some((i: any) => i.id === deepLinkId) : true;
  const { data: deepLinkItem } = useQuery({
    queryKey: ["flow-deep-link-item", deepLinkId],
    enabled: !!deepLinkId && !inFeed && !flowItemsFetching,

    queryFn: async () => {
      const { data } = await supabase
        .from("flow_items")
        .select("*")
        .eq("id", deepLinkId!)
        .maybeSingle();
      if (!data) return null;
      // Enrich with uploader attribution from `profiles_public` so the
      // FlowCard renders the avatar + display name immediately on arrival
      // (otherwise the poster row would stay stuck on the skeleton state
      // forever for deep-linked items).
      if ((data as any).user_id) {
        const { data: prof } = await supabase
          .from("profiles_public")
          .select("user_id, display_name, avatar_url, username")
          .eq("user_id", (data as any).user_id)
          .maybeSingle();
        return mergeDeepLinkProfile(data as any, prof ?? null);
      }
      return mergeDeepLinkProfile(data as any, null);
    },
  });

  const allItems = useMemo(
    () => mergeDeepLinkIntoFeed(deepLinkItem as any, baseItems as any[]),
    [baseItems, deepLinkItem],
  );

  // Engagement counts (likes + comments) and per-user liked set for visible items.
  const visibleIds = allItems.map((i: any) => i.id);
  const { data: engagement } = useQuery({
    queryKey: ["flow-engagement", visibleIds.join(",") || "none", user?.id ?? "guest"],
    enabled: calibrated && visibleIds.length > 0,
    queryFn: async () => {
      const [likes, comments, mine] = await Promise.all([
        supabase.from("flow_interactions").select("flow_item_id").eq("action", "like").in("flow_item_id", visibleIds),
        supabase.from("flow_comments").select("flow_item_id").in("flow_item_id", visibleIds),
        user
          ? supabase.from("flow_interactions").select("flow_item_id").eq("action", "like").eq("user_id", user.id).in("flow_item_id", visibleIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);
      const tally = (rows: any[] | null | undefined) => {
        const m = new Map<string, number>();
        (rows ?? []).forEach((r: any) => m.set(r.flow_item_id, (m.get(r.flow_item_id) ?? 0) + 1));
        return m;
      };
      return {
        likes: tally(likes.data),
        comments: tally(comments.data),
        liked: new Set((mine.data ?? []).map((r: any) => r.flow_item_id)),
      };
    },
  });
  // Deep-link: when navigated with ?item=<flow_item_id>, jump the swipe
  // cursor to that card once, then strip the param so subsequent swipes
  // aren't snapped back to the deep-linked card on every index change.
  // We key off the targetId (not currentIndex) so the effect only fires
  // when the URL actually changes — preventing the "can't swipe left/right"
  // bug where every advance got reset to the deep-linked item.
  // Deep-link resolution is two-phase:
  //   Phase 1 (prepend): the deep-linked item arrives via the standalone
  //     fetch and is prepended to allItems while the main feed is still
  //     loading. We pin currentIndex to that prepended copy so the user
  //     immediately sees the card they clicked — but we DO NOT strip
  //     ?item yet, because the prepended copy disappears once the real
  //     feed loads (mergeDeepLinkIntoFeed dedupes by id), and naively
  //     leaving currentIndex at 0 would land them on the wrong card.
  //   Phase 2 (settled): once the item is present in the real baseItems
  //     feed, we re-resolve the index against the live list, mark the
  //     deep link as applied, and strip ?item so subsequent swipes are
  //     not reverted.
  const appliedDeepLinkRef = useRef<string | null>(null);
  const lockedDeepLinkItemRef = useRef<string | null>(null);
  const suppressSwipeRestoreRef = useRef(false);
  const pendingDeepLinkId = requestedFlowItemId;
  const displayedIndex = resolveDisplayedFlowIndex({
    currentIndex,
    allItems: allItems as any[],
    baseItems: baseItems as any[],
    targetId: pendingDeepLinkId ?? lockedDeepLinkItemRef.current,
    flowItemsFetching,
    hasFallbackItem: !!deepLinkItem || !!(pendingDeepLinkId ?? lockedDeepLinkItemRef.current),
  });
  const currentItem = allItems.length > 0 ? allItems[displayedIndex] : null;
  useEffect(() => {
    if (!requestedFlowItemId) return;
    lockedDeepLinkItemRef.current = requestedFlowItemId;
    appliedDeepLinkRef.current = null;
    suppressSwipeRestoreRef.current = true;
  }, [requestedFlowItemId]);

  useEffect(() => {
    const targetId = pendingDeepLinkId ?? lockedDeepLinkItemRef.current;
    if (!targetId) return;
    if (allItems.length === 0) return;

    const selection = resolveDeepLinkSelection(targetId, allItems as any[], baseItems as any[], {
      flowItemsFetching,
      hasFallbackItem: !!deepLinkItem || lockedDeepLinkItemRef.current === targetId,
    });

    if (!selection) {
      console.log("[FlowDeepLink] missing-selection", {
        targetId,
        pendingDeepLinkId,
        flowItemsFetching,
        feedScope,
        baseItemIds: baseItems.map((item: any) => item.id),
      });
      // Item not in current scope — widen so the next refetch surfaces it.
      if (pendingDeepLinkId && !flowItemsFetching && !deepLinkItem && feedScope !== "all") {
        setFeedScope("all");
        setSelectedCategories(CATEGORIES);
      }
      return;
    }

    lockedDeepLinkItemRef.current = targetId;
    const normalizedIndex = normalizeLoopedIndex(currentIndex, allItems.length);
    const visibleItemId = allItems[displayedIndex]?.id ?? null;

    console.log("[FlowDeepLink] resolve", {
      targetId,
      pendingDeepLinkId,
      currentIndex,
      normalizedIndex,
      selectionIndex: selection.index,
      visibleItemId,
      visibleTitle: allItems[displayedIndex]?.title ?? null,
      targetTitle: allItems[selection.index]?.title ?? null,
      shouldFinalize: selection.shouldFinalize,
      flowItemsFetching,
    });

    // Always re-pin so the user stays on the right card as the feed
    // hydrates and re-orders around the prepended deep-link copy.
    suppressSwipeRestoreRef.current = true;
    if (shouldRepinDeepLink({
      currentIndex,
      targetIndex: selection.index,
      itemCount: allItems.length,
      visibleItemId,
      targetId,
      isAdvancing,
    })) {
      setCurrentIndex((cur) => (cur === selection.index ? cur : selection.index));
    }

    const targetIsVisible =
      allItems[selection.index]?.id === targetId && visibleItemId === targetId;

    if (!selection.shouldFinalize || !targetIsVisible) return;

    console.log("[FlowDeepLink] finalized", {
      targetId,
      selectionIndex: selection.index,
      visibleItemId,
      visibleTitle: allItems[displayedIndex]?.title ?? null,
    });

    // Mark the deep link as applied only once the target is stable enough
    // to survive URL cleanup; this avoids stale clicks getting "stuck" as
    // the permanent first card when a fallback copy hydrates before the real feed.
    appliedDeepLinkRef.current = targetId;

    // Once the item is present in the real feed, clean the URL so future
    // refreshes don't carry a stale `?item=` param.
    if (searchParams.get("item")) {
      const next = new URLSearchParams(searchParams);
      next.delete("item");
      setSearchParams(next, { replace: true });
    }
  }, [allItems, baseItems, currentIndex, deepLinkItem, pendingDeepLinkId, searchParams, feedScope, flowItemsFetching, setSearchParams, isAdvancing, displayedIndex]);

  useEffect(() => {
    if (pendingDeepLinkId || lockedDeepLinkItemRef.current) return;
    appliedDeepLinkRef.current = null;
    suppressSwipeRestoreRef.current = false;
  }, [pendingDeepLinkId]);

  const handleExitFlow = useCallback(() => {
    if (embedded) {
      navigate("/flow", { state: { from: `${location.pathname}${location.search}${location.hash}` } });
      return;
    }

    const fromState = (location.state as { from?: string } | null)?.from;
    const currentPath = `${location.pathname}${location.search}${location.hash}`;

    if (fromState && fromState !== currentPath) {
      navigate(fromState);
      return;
    }

    const historyIndex = typeof window !== "undefined" ? window.history.state?.idx : 0;
    if (typeof historyIndex === "number" && historyIndex > 0) {
      navigate(-1);
      return;
    }

    navigate("/discover");
  }, [embedded, location.hash, location.pathname, location.search, location.state, navigate]);

  // Batched coin lookup keyed by uploader (creator_id). Coins are now
  // profile-bound, so the "$TICKER → speculate" pill on a Flow card means
  // "the artist behind this post has a tradeable profile coin".
  const { data: coinByCreator } = useFlowCoinsByCreator(
    allItems.map((i: any) => i.user_id),
  );

  const activeFlowCategory = feedScope === "all" || selectedCategories.length !== 1 ? "all" : selectedCategories[0];

  const pickFlowCategory = (cat: string) => {
    if (cat === "all") {
      setSelectedCategories(CATEGORIES);
      setPreferredCategories(CATEGORIES);
      setFeedScope("all");
      void persistFlowPrefs({ scope: "all", preferred: CATEGORIES });
      return;
    }
    setSelectedCategories([cat]);
    setPreferredCategories([cat]);
    setFeedScope("preferred");
    void persistFlowPrefs({ scope: "preferred", preferred: [cat] });
  };

  const handleCalibrationSelect = (option: string) => {
    const updated = selectedCategories.includes(option)
      ? selectedCategories.filter((c) => c !== option)
      : [...selectedCategories, option];
    setSelectedCategories(updated);
  };

  const finishCalibration = () => {
    const cats = selectedCategories.length > 0 ? selectedCategories : CATEGORIES;
    setSelectedCategories(cats);
    setPreferredCategories(cats);
    setFeedScope("preferred");
    void persistFlowPrefs({ scope: "preferred", preferred: cats });
    setCalibrated(true);

    // v10.3 — always show the swipe tutorial after calibration finishes.
    setShowTutorialOverlay(true);

  };

  // Switch the feed between the user's preferred categories and the global "All" view.
  // Preferences stay intact in localStorage; only the active scope flips.
  //
  // We reset every piece of feed-position state so swipe never shows a
  // mid-sequence card from the previous scope and browse always lands at
  // the top of the new feed.
  const setScope = useCallback(
    (scope: "all" | "preferred") => {
      if (scope === feedScope) return;
      // Snapshot the current browse scroll for the scope we're leaving so
      // toggling back to it later restores the same view. We mark it as
      // visited so even a saved 0 ("user was at top") replays correctly
      // and isn't mistaken for "never visited".
      const leavingEl = flowContentRef.current;
      if (leavingEl) {
        browseScrollByScopeRef.current[feedScope] = leavingEl.scrollTop;
      }
      browseScopeVisitedRef.current[feedScope] = true;

      // Snapshot the current swipe cursor for the scope we're leaving so
      // toggling back returns the user to the same card. Mark visited so a
      // saved 0 ("user was on the first card") replays correctly.
      swipeIndexByScopeRef.current[feedScope] = currentIndex;
      swipeScopeVisitedRef.current[feedScope] = true;

      // Engage the transition flag *before* the state flip so the overlay
      // mounts in the same paint as the new query, not a frame later.
      setScopeSwitching(true);
      if (scopeSwitchTimerRef.current) clearTimeout(scopeSwitchTimerRef.current);
      scopeSwitchTimerRef.current = setTimeout(() => {
        setScopeSwitching(false);
      }, SCOPE_TRANSITION_MS);

      setFeedScope(scope);
      void persistFlowPrefs({ scope });
      const next =
        scope === "all"
          ? CATEGORIES
          : preferredCategories.length > 0
            ? preferredCategories
            : CATEGORIES;
      setSelectedCategories(next);
      // Swipe view: restore the saved card index when toggling back to a
      // previously-visited scope; brand-new scopes start at card #0.
      const shouldRestoreSwipe = swipeScopeVisitedRef.current[scope];
      if (!pendingDeepLinkId && !suppressSwipeRestoreRef.current) {
        setCurrentIndex(shouldRestoreSwipe ? swipeIndexByScopeRef.current[scope] : 0);
      }
      setExpandedCard(false);
      // Cancel any half-completed swipe animation.
      x.set(0);
      y.set(0);
      // Browse view: restore the saved scroll only when toggling back to a
      // scope the user has already visited. A brand-new scope starts at the
      // top so the user sees the freshest content first. Defer one frame
      // so the new feed has a chance to render its rows before we scroll.
      const shouldRestore = browseScopeVisitedRef.current[scope];
      const targetTop = shouldRestore ? browseScrollByScopeRef.current[scope] : 0;
      requestAnimationFrame(() => {
        flowContentRef.current?.scrollTo({ top: targetTop, behavior: "auto" });
      });
    },
    [persistFlowPrefs, preferredCategories, feedScope, currentIndex, x, y],
  );

  // Cleanup the scope-transition timer on unmount so it can't fire after
  // the component is gone (avoids React's "set state on unmounted" warning).
  useEffect(() => {
    return () => {
      if (scopeSwitchTimerRef.current) clearTimeout(scopeSwitchTimerRef.current);
    };
  }, []);

  // Composite signal used by the swipe + browse views to render a fade
  // loader. True while the user is mid-scope-flip OR while React Query is
  // actively re-fetching the feed (covers slow networks). Card content is
  // dimmed and a centered loader fades in so users never see an empty
  // stack mid-refresh.
  const isFeedRefreshing = scopeSwitching || flowItemsFetching;

  // True from the moment a swipe action commits until the next card has
  // mounted. Combined with `expandedCard`, this is what gates further
  // gestures so a fast user can't fling card N's content into card N+1's
  // mutation queue. The 200ms here matches the `advanceCard` settle delay
  // — long enough for the exit animation to finish, short enough that the
  // next card feels immediately interactive.
  const advanceCard = useCallback(() => {
    console.log("[FlowAdvance]", { currentIndex, allItemsLen: allItems.length, baseItemsLen: baseItems.length, isAdvancing, currentItemId: currentItem?.id, feedScope, selectedCategories });
    lockedDeepLinkItemRef.current = null;
    appliedDeepLinkRef.current = null;
    suppressSwipeRestoreRef.current = false;
    // Strip any stale ?item= deep-link param so it can't re-pin the deck
    // back to the original card on the next render (previously caused the
    // feed to feel "stuck" on 1–2 items after entering Flow via a share link).
    if (searchParams.get("item")) {
      const next = new URLSearchParams(searchParams);
      next.delete("item");
      setSearchParams(next, { replace: true });
    }
    setIsAdvancing(true);
    if (advancingTimerRef.current) clearTimeout(advancingTimerRef.current);
    advancingTimerRef.current = setTimeout(() => {
      setCurrentIndex((i) => i + 1); // No cap — modulo handles looping
      setExpandedCard(false);
      setIsAdvancing(false);
    }, 200);
  }, [searchParams, setSearchParams, currentIndex, allItems.length, baseItems.length, isAdvancing, currentItem?.id, feedScope, selectedCategories]);

  // Clean up the advancing timer on unmount so it can't fire after the
  // component is gone.
  useEffect(() => {
    return () => {
      if (advancingTimerRef.current) clearTimeout(advancingTimerRef.current);
    };
  }, []);

  const performAction = useCallback((action: string, _unused?: string, item?: any) => {
    const targetItem = item || currentItem;
    if (!targetItem) return;
    if (navigator.vibrate) navigator.vibrate(20);
    if (soundEnabled) playSwipeSound(action === "profile" ? "up" : action === "dislike" ? "left" : action === "comment" ? "down" : action === "like" ? "up" : "right");

    if (action === "profile") {
      // Up-swipe / avatar tap: open the creator peek sheet so the user can
      // explore who made this work without leaving Flow. `resolvePeekTarget`
      // guarantees we point at the *item's* creator, never the viewer.
      const peek = resolvePeekTarget(targetItem);
      if (!peek) return;
      setPeekCreatorId(peek.creatorId);
      setPeekInitial(peek.initial);
      setPeekOpen(true);
      return;
    }
    if (action === "like") {
      // Toggle: if user already liked, unlike. Otherwise, like + animate +
      // award engagement reward (capped server-side).
      if (!user) {
        requireAuth("Sign in to like this");
        return;
      }
      // Read current liked state from cache (engagement query).
      const alreadyLiked = !!engagement?.liked.has(targetItem.id);
      interact.mutate({ itemId: targetItem.id, action, unlike: alreadyLiked });
      if (!alreadyLiked) {
        // Heart-burst overlay + haptic + reward attempt.
        setHeartBurst({ key: Date.now(), itemId: targetItem.id });
        if (navigator.vibrate) navigator.vibrate([15, 40, 25]);
        awardEngagementReward({
          userId: user.id,
          action: "like_work",
          referenceId: targetItem.id,
          description: "Liked a Flow post",
        }).then((r) => {
          if (r.status === "awarded" && r.amount > 0) {
            toast.success(`+${r.amount} $RHOZE`, { description: "Thanks for the love" });
          }
        }).catch(() => { });
      }
      return;
    }
    if (action === "comment") {
      setCommentItem(targetItem);
      setCommentSheetOpen(true);
      return;
    }
    if (action === "share") {
      setShareItem(targetItem);
      setShareDialogOpen(true);
      return;
    }
    // dislike / skip / next: record + advance.
    if (user) interact.mutate({ itemId: targetItem.id, action });
    advanceCard();
  }, [currentItem, interact, advanceCard, soundEnabled, user, engagement]);

  // Lock all swipe gestures while:
  //   • a card is expanded (taps inside the detail view should never
  //     bleed into a swipe), or
  //   • a previous swipe is still mid-transition (the card stack is
  //     between cards — accepting input here would mix gestures across
  //     two cards), or
  //   • the feed is refreshing (the visible card may not match what the
  //     user thinks they're acting on).
  const swipeLocked = expandedCard || isAdvancing || isFeedRefreshing;

  const handleDragEnd = useCallback((_: any, info: PanInfo) => {
    // Defensive: framer's `drag={false}` already prevents the drag from
    // starting, but this guards against races where the lock engages
    // mid-gesture (e.g. a refresh kicks in while the user is dragging).
    if (swipeLocked) {
      x.set(0);
      y.set(0);
      return;
    }
    const { offset } = info;
    const threshold = 80;

    if (Math.abs(offset.x) > Math.abs(offset.y)) {
      if (offset.x > threshold) performAction(swipeMap.right);
      else if (offset.x < -threshold) performAction(swipeMap.left);
    } else {
      if (offset.y < -threshold) performAction(swipeMap.up);
      else if (offset.y > threshold) performAction(swipeMap.down);
    }
  }, [performAction, swipeMap, swipeLocked, x, y]);

  // Idle hint timer — show corner hints after 4s of no interaction, hide on any activity
  const resetIdleTimer = useCallback(() => {
    setShowIdleHints(false);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => setShowIdleHints(true), 4000);
  }, []);

  useEffect(() => {
    if (!calibrated || !currentItem || viewMode !== "swipe") return;
    resetIdleTimer();
    const events = ["pointerdown", "pointermove", "keydown", "scroll"];
    events.forEach((e) => window.addEventListener(e, resetIdleTimer, { passive: true }));
    return () => {
      events.forEach((e) => window.removeEventListener(e, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [calibrated, currentItem, viewMode, resetIdleTimer]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!calibrated || !currentItem) return;
      // Maze-style nav: if a sheet is open, ↑ closes it (steps "back" to the
      // post) and ↓ also closes it. Only when nothing is open do arrows
      // trigger swipe actions. Prevents the bug where ↑ from comments
      // immediately opened the profile sheet on top of the comment sheet.
      if (peekOpen || commentSheetOpen || shareDialogOpen || expandedCard) {
        if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "Escape") {
          e.preventDefault();
          if (peekOpen) setPeekOpen(false);
          else if (commentSheetOpen) setCommentSheetOpen(false);
          else if (shareDialogOpen) setShareDialogOpen(false);
          else if (expandedCard) setExpandedCard(false);
        }
        return;
      }
      if (e.key === "ArrowUp") performAction(swipeMap.up);
      if (e.key === "ArrowDown") performAction(swipeMap.down);
      if (e.key === "ArrowLeft") performAction(swipeMap.left);
      if (e.key === "ArrowRight") performAction(swipeMap.right);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [calibrated, currentItem, performAction, swipeMap, peekOpen, commentSheetOpen, shareDialogOpen, expandedCard]);

  // ──── ONBOARDING ────
  if (!calibrated) {
    return (
      <div className={cn(
        "relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-muted via-background to-muted/50",
        embedded ? "h-full min-h-[520px]" : "min-h-[calc(100vh-3.5rem)] -m-4 md:-m-8",
      )}>
        <div className="absolute top-20 left-1/4 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-20 right-1/4 w-72 h-72 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm text-center px-6"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
            className="h-16 w-16 mx-auto mb-6 rounded-2xl bg-primary/10 flex items-center justify-center"
          >
            <Sparkles className="h-8 w-8 text-primary" />
          </motion.div>

          <h2 className="font-display text-xl font-bold text-foreground mb-2">What are you into?</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-8 max-w-xs mx-auto">
            Calibrate your feed. Pick what inspires you.
          </p>

          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat}
                variant={selectedCategories.includes(cat) ? "default" : "outline"}
                size="sm"
                onClick={() => handleCalibrationSelect(cat)}
                className="capitalize rounded-full"
              >
                {cat}
              </Button>
            ))}
          </div>

          <Button onClick={finishCalibration} className="rounded-full px-8">
            Enter Flow
          </Button>

          {/* Guest CTA — shared component, also rendered as a floating pill
              on the main swipe/browse view so the prompt is consistent across
              every Flow Mode entry point. */}
          <FlowGuestCTA variant="card" className="mt-8" />
        </motion.div>
      </div>
    );
  }

  // ──── MAIN SWIPE VIEW ────
  return (
    <div
      ref={flowContentRef}
      className={cn(
        "relative flex flex-col overflow-hidden",
        embedded ? "h-full min-h-[520px]" : "min-h-[calc(100vh-3.5rem)] -m-4 md:-m-8",
      )}
    >
      {/* Dynamic background */}
      <FlowCardBackground
        fileUrl={currentItem?.file_url}
        category={currentItem?.category || "design"}
      />

      {/* Shared guest CTA — floats above swipe + browse views so the prompt
          is identical regardless of which Flow Mode entry path the visitor
          arrived through. Renders nothing for signed-in users. */}
      <FlowGuestCTA variant="floating" />

      {/* Surface chips render lower, after the top bar — see below. */}

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 md:px-6">
        <div className="flex items-center gap-1 rounded-full bg-card/60 p-1 backdrop-blur-sm">
          <SelectPill active={viewMode === "swipe"} layoutId="flow-view-mode" onClick={() => setViewMode("swipe")}>Swipe</SelectPill>
          <SelectPill active={viewMode === "browse"} layoutId="flow-view-mode" onClick={() => setViewMode("browse")}>Browse</SelectPill>
        </div>

        {/* v11 Pillar 7 (May 30 2026) — feed tabs hoisted into the top bar
            so the All / Following pill sits inline with Swipe / Browse and
            the icon cluster, freeing vertical real-estate above the deck. */}
        <div
          role="tablist"
          aria-label="Filter feed"
          className="inline-flex items-center gap-1 rounded-full border border-border/40 bg-background/80 backdrop-blur-xl px-1 py-1 shadow-[0_8px_24px_-12px_hsl(var(--foreground)/0.25)]"
        >
          {(() => {
            const showFollowing =
              preferredCategories.length > 0 &&
              preferredCategories.length < CATEGORIES.length;
            const tabs: { id: string; label: string; active: boolean; onClick: () => void }[] = [
              {
                id: "all",
                label: "All",
                active: feedScope === "all" || !showFollowing,
                onClick: () => {
                  setSurfaceFilter("all");
                  setScope("all");
                },
              },
            ];
            if (showFollowing) {
              tabs.push({
                id: "following",
                label: "Following",
                active: feedScope === "preferred",
                onClick: () => {
                  setSurfaceFilter("all");
                  setScope("preferred");
                },
              });
            }
            return tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.active}
                onClick={tab.onClick}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1 text-xs font-medium tracking-tight transition-all duration-200",
                  tab.active
                    ? "bg-foreground text-background shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40",
                )}
              >
                {tab.label}
              </button>
            ));
          })()}
        </div>

        {/* Inline scope-refresh pill — sits next to the scope toggle so the
            user sees a localized "feed is updating" affordance the moment
            they flip scopes, without waiting on the full-card overlay. */}
        <AnimatePresence>
          {isFeedRefreshing && (
            <motion.div
              key="scope-refresh-pill"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-card/70 backdrop-blur-sm border border-border/40 px-2.5 py-1 text-[11px] font-body text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              Refreshing feed…
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-1.5 shrink-0">
          <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full bg-card/60 backdrop-blur-sm hover:bg-card/80">
                <Settings2 className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[340px] flex flex-col">
              <SheetHeader>
                <SheetTitle className="font-display">Flow Settings</SheetTitle>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto space-y-6 pt-4">
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Content Types</h3>

                  {/* Master toggle: when ON, the feed surfaces every category
                      (global feed). When OFF, only the user's preferred picks below
                      drive the sort. Per-category switches are disabled while ON
                      to make the relationship obvious. */}
                  <div className="flex items-center justify-between mb-3 pb-3 border-b border-border/50">
                    <div>
                      <Label htmlFor="all-categories-toggle" className="text-sm font-medium cursor-pointer">
                        All categories
                      </Label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Show the global feed
                      </p>
                    </div>
                    <Switch
                      id="all-categories-toggle"
                      checked={feedScope === "all"}
                      onCheckedChange={(checked) => setScope(checked ? "all" : "preferred")}
                    />
                  </div>

                  <div className="space-y-2.5">
                    {CATEGORIES.map((cat) => {
                      const isOn = feedScope === "all"
                        ? true
                        : preferredCategories.includes(cat);
                      return (
                        <div key={cat} className="flex items-center justify-between">
                          <Label
                            htmlFor={`cat-${cat}`}
                            className={cn(
                              "capitalize text-sm cursor-pointer",
                              feedScope === "all" && "text-muted-foreground",
                            )}
                          >
                            {cat}
                          </Label>
                          <Switch
                            id={`cat-${cat}`}
                            checked={isOn}
                            disabled={feedScope === "all"}
                            onCheckedChange={(checked) => {
                              const updated = checked
                                ? [...preferredCategories, cat]
                                : preferredCategories.filter((c) => c !== cat);
                              const final = updated.length === 0 ? CATEGORIES : updated;
                              setPreferredCategories(final);
                              setSelectedCategories(final);
                              void persistFlowPrefs({ preferred: final });
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Other</h3>
                  <div className="flex items-center justify-between mb-3">
                    <Label htmlFor="sound-toggle" className="text-sm cursor-pointer">Swipe sounds</Label>
                    <Switch
                      id="sound-toggle"
                      checked={soundEnabled}
                      onCheckedChange={(checked) => {
                        setSoundEnabled(checked);
                        localStorage.setItem("flow-sound-enabled", String(checked));
                      }}
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full rounded-lg text-xs"
                    onClick={() => {
                      setSettingsOpen(false);
                      setCalibrated(false);
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-2" />
                    Recalibrate
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full rounded-lg text-xs mt-2"
                    onClick={() => {
                      setPreferredCategories(CATEGORIES);
                      setSelectedCategories(CATEGORIES);
                      setFeedScope("all");
                      void persistFlowPrefs({ scope: "all", preferred: CATEGORIES });
                      setCurrentIndex(0);
                      x.set(0);
                      y.set(0);
                      flowContentRef.current?.scrollTo({ top: 0, behavior: "auto" });
                      setSettingsOpen(false);
                      toast.success("Flow preferences reset", {
                        description: "Showing all categories.",
                      });
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-2" />
                    Reset Flow preferences
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full rounded-lg text-xs mt-2"
                    onClick={() => {
                      setSettingsOpen(false);
                      setShowTutorialOverlay(true);
                      if (tutorialTimerRef.current) clearTimeout(tutorialTimerRef.current);
                      tutorialTimerRef.current = setTimeout(() => {
                        setShowTutorialOverlay(false);
                      }, 8000);
                    }}
                  >
                    <ChevronUp className="h-3.5 w-3.5 mr-2" />
                    Show Swipe Tutorial
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
          {/* Compose entry — guests get an inline "Sign up to post" popover
              instead of the upload sheet. SignUpToPostPrompt is a no-op for
              authenticated users so the original onClick fires unchanged. */}
          <SignUpToPostPrompt>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-full bg-card/60 backdrop-blur-sm hover:bg-card/80"
              onClick={() => setAddOpen(true)}
              aria-label="Add to Flow"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </SignUpToPostPrompt>

          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-full bg-card/60 backdrop-blur-sm hover:bg-card/80"
            onClick={handleExitFlow}
            aria-label={embedded ? "Expand Flow Mode" : "Exit Flow Mode"}
            title={embedded ? "Expand Flow Mode" : "Exit Flow Mode"}
          >
            {embedded ? <Maximize2 className="h-4 w-4" /> : <X className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Category choices. One pill slides to the active filter. */}
      <div className="relative z-10 flex max-w-full gap-2 overflow-x-auto px-4 pb-2 md:px-6" role="group" aria-label="Categories">
        <SelectPill active={activeFlowCategory === "all"} layoutId="flow-category" onClick={() => pickFlowCategory("all")}>All</SelectPill>
        {CATEGORIES.map((cat) => (
          <SelectPill key={cat} active={activeFlowCategory === cat} layoutId="flow-category" onClick={() => pickFlowCategory(cat)} className="capitalize">
            {cat}
          </SelectPill>
        ))}
      </div>



      {/* Non-"All" filters are handled by feeding mapped Connect rows into
          the existing FlowCard deck (see baseItems). No separate overlay UI. */}




      {/* ═══ SWIPE VIEW ═══ */}

      {viewMode === "swipe" && (
        <div className="relative z-10 flex flex-1 items-center justify-center px-4 pb-36 pt-2 md:pb-40">
          {/*
            Hard failure of the feed loader (or its profiles_public lookup)
            takes precedence over the empty state — otherwise the user sees
            a misleading "Nothing here yet" CTA when the real problem is a
            network/RLS error they could resolve by retrying.
          */}
          {flowItemsIsError ? (
            <FlowFeedErrorState
              error={flowItemsError}
              onRetry={() => void refetchFlowItems()}
              isRetrying={flowItemsFetching}
            />
          ) : (
            <div className="relative w-full flex items-center justify-center">
              {/* Card stack — dimmed during a refresh so the loader overlay
                reads as "this content is updating" rather than "the app
                hung". `pointer-events-none` while refreshing prevents a
                stray swipe from queueing a stale-card interaction. */}
              <motion.div
                className="w-full flex items-center justify-center"
                animate={{ opacity: isFeedRefreshing ? 0.35 : 1 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                style={{ pointerEvents: isFeedRefreshing ? "none" : "auto" }}
              >
                <AnimatePresence mode="wait">
                  {currentItem ? (
                    <motion.div
                      key={`${currentItem.id}-${currentIndex}`}
                      className={cn(
                        "w-full max-w-xs md:max-w-sm will-change-transform relative",
                        swipeLocked ? "cursor-default" : "cursor-grab active:cursor-grabbing",
                      )}
                      drag={!swipeLocked}
                      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                      dragElastic={0.5}
                      dragTransition={{ bounceStiffness: 400, bounceDamping: 30 }}
                      onDragEnd={handleDragEnd}
                      style={{ x, y, rotateZ, opacity: cardOpacity, scale: cardScale, boxShadow: shadowIntensity }}
                      initial={{ opacity: 0, scale: 0.97, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12, ease: "easeOut" } }}
                      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                      whileTap={{ scale: 0.99 }}
                    >
                      <FlowCard
                        item={currentItem}
                        expanded={expandedCard}
                        disableMediaInteractions
                        onToggleExpand={() => setExpandedCard(!expandedCard)}
                        onLike={() => performAction("like")}
                        onComment={() => performAction("comment")}
                        onShare={() => performAction("share")}
                        liked={engagement?.liked.has(currentItem.id)}
                        likeCount={engagement?.likes.get(currentItem.id) ?? 0}
                        commentCount={engagement?.comments.get(currentItem.id) ?? 0}
                        onDelete={() => deleteFlowItem.mutate(currentItem.id)}
                        isOwner={currentItem.user_id === user?.id}
                        isAdmin={isAdmin}
                        profilesLoading={flowItemsFetching}
                        coin={(currentItem as any).user_id ? coinByCreator?.get((currentItem as any).user_id) ?? null : null}
                      />
                      {/* Heart-burst overlay — celebratory feedback when the
                        user likes the visible card. Re-keys per-tap so the
                        animation replays on rapid taps. Pointer-events off
                        so it never blocks subsequent gestures. */}
                      <AnimatePresence>
                        {heartBurst && heartBurst.itemId === currentItem.id && (
                          <motion.div
                            key={heartBurst.key}
                            className="pointer-events-none absolute inset-0 flex items-center justify-center"
                            initial={{ opacity: 0, scale: 0.4 }}
                            animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.3, 1.15, 1.4] }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.9, times: [0, 0.2, 0.6, 1], ease: "easeOut" }}
                            onAnimationComplete={() => setHeartBurst(null)}
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor" className="h-32 w-32 text-rose-500 drop-shadow-[0_8px_30px_rgba(244,63,94,0.6)]">
                              <path d="M12 21s-7-4.35-9.5-9.05C.84 8.36 2.4 4.5 6.05 4.5c2.05 0 3.49 1.05 4.45 2.5C11.46 5.55 12.9 4.5 14.95 4.5c3.65 0 5.21 3.86 3.55 7.45C19 16.65 12 21 12 21z" />
                            </svg>
                            {/* Floating "+1" sparkles */}
                            {[0, 1, 2, 3, 4].map((i) => (
                              <motion.span
                                key={i}
                                className="absolute text-rose-500 font-bold text-sm"
                                initial={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
                                animate={{
                                  opacity: [0, 1, 0],
                                  x: Math.cos((i / 5) * Math.PI * 2) * 80,
                                  y: Math.sin((i / 5) * Math.PI * 2) * 80 - 20,
                                  scale: [0.5, 1, 0.7],
                                }}
                                transition={{ duration: 0.8, delay: 0.05 * i, ease: "easeOut" }}
                              >
                                ♥
                              </motion.span>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  ) : isFeedRefreshing ? (
                    // Suppress the "Nothing here yet" CTA while a refresh is
                    // in flight — otherwise users briefly see an empty-state
                    // pitch that disappears as soon as the new feed lands.
                    <div className="h-72 w-full max-w-xs md:max-w-sm" aria-hidden="true" />
                  ) : (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center px-4">
                      <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-card/60 backdrop-blur-sm">
                        <Sparkles className="h-8 w-8 text-primary" />
                      </div>
                      <h2 className="mb-2 font-display text-xl font-bold text-foreground">Nothing here yet</h2>
                      <p className="mx-auto mb-6 max-w-xs text-sm text-muted-foreground">Be the first to share your work.</p>
                      <Button onClick={() => setAddOpen(true)} className="rounded-full px-6">
                        <Plus className="mr-2 h-4 w-4" />
                        Share Your Work
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>

              {/* Centered fade loader — appears whenever the feed is mid-
                refresh (scope flip or active query fetch). Sits above the
                dimmed cards so users immediately see *why* the stack just
                stopped responding. */}
              <AnimatePresence>
                {isFeedRefreshing && (
                  <motion.div
                    key="scope-fade-loader"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                    role="status"
                    aria-live="polite"
                    aria-label="Refreshing feed"
                  >
                    <div className="flex items-center gap-2 rounded-full bg-card/80 backdrop-blur-md border border-border/40 px-4 py-2 shadow-md">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span className="text-xs font-body font-medium text-foreground">
                        Refreshing feed…
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {/* ═══ BROWSE VIEW ═══ */}
      {viewMode === "browse" && (
        <div
          ref={flowContentRef}
          className="relative z-10 flex-1 overflow-y-auto px-4 pb-28 pt-2 md:px-8"
        >
          {flowItemsIsError ? (
            <div className="pt-20">
              <FlowFeedErrorState
                error={flowItemsError}
                onRetry={() => void refetchFlowItems()}
                isRetrying={flowItemsFetching}
              />
            </div>
          ) : (
            <div className="relative">
              {/* Browse grid mirrors the swipe view's transition contract:
                  dim the existing items, mount a centered loader pill above.
                  Keeps the layout (column heights) stable across the flip. */}
              <motion.div
                animate={{ opacity: isFeedRefreshing ? 0.35 : 1 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                style={{ pointerEvents: isFeedRefreshing ? "none" : "auto" }}
              >
                {allItems.length > 0 ? (
                  <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
                    {allItems.map((item) => (
                      <div key={item.id} className="break-inside-avoid">
                        <FlowCard
                          item={item}
                          expanded={false}
                          onToggleExpand={() => { }}
                          onLike={() => performAction("like", undefined, item)}
                          onComment={() => performAction("comment", undefined, item)}
                          onShare={() => performAction("share", undefined, item)}
                          liked={engagement?.liked.has(item.id)}
                          likeCount={engagement?.likes.get(item.id) ?? 0}
                          commentCount={engagement?.comments.get(item.id) ?? 0}
                          onDelete={() => deleteFlowItem.mutate(item.id)}
                          isOwner={item.user_id === user?.id}
                          isAdmin={isAdmin}
                          profilesLoading={flowItemsFetching}
                          coin={(item as any).user_id ? coinByCreator?.get((item as any).user_id) ?? null : null}
                        />
                      </div>
                    ))}
                  </div>
                ) : isFeedRefreshing ? (
                  // Reserve vertical space so the centered loader has
                  // something to overlay even before the first item lands.
                  <div className="h-96" aria-hidden="true" />
                ) : (
                  <div className="flex flex-col items-center justify-center pt-20 text-center">
                    <Sparkles className="h-8 w-8 text-primary mb-4" />
                    <h2 className="mb-2 font-display text-xl font-bold text-foreground">Nothing here yet</h2>
                    <p className="mx-auto mb-6 max-w-xs text-sm text-muted-foreground">Be the first to share your work.</p>
                    <Button onClick={() => setAddOpen(true)} className="rounded-full px-6">
                      <Plus className="mr-2 h-4 w-4" />
                      Share Your Work
                    </Button>
                  </div>
                )}
              </motion.div>

              <AnimatePresence>
                {isFeedRefreshing && (
                  <motion.div
                    key="browse-fade-loader"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="pointer-events-none absolute inset-x-0 top-24 flex justify-center"
                    role="status"
                    aria-live="polite"
                    aria-label="Refreshing feed"
                  >
                    <div className="flex items-center gap-2 rounded-full bg-card/80 backdrop-blur-md border border-border/40 px-4 py-2 shadow-md">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      <span className="text-xs font-body font-medium text-foreground">
                        Refreshing feed…
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {/* ═══ FULL SWIPE TUTORIAL OVERLAY — first-time or on-demand ═══ */}
      <AnimatePresence>
        {currentItem && viewMode === "swipe" && showTutorialOverlay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="absolute inset-0 z-50 flex items-center justify-center pointer-events-auto"
            onClick={() => {
              setShowTutorialOverlay(false);
              localStorage.setItem(`flow-tutorial-seen-${calibrationKey}`, "true");
              if (tutorialTimerRef.current) clearTimeout(tutorialTimerRef.current);
            }}
          >
            <div className="absolute inset-0 bg-black/50" />
            <div className="relative flex flex-col items-center gap-8">
              {/* Up — open creator profile peek */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                <span className="flex flex-col items-center gap-1 text-white/90">
                  <ChevronUp className="h-6 w-6" />
                  <span className="text-sm font-medium">Profile</span>
                </span>
              </motion.div>
              {/* Middle row: Left + Center + Right */}
              <div className="flex items-center gap-16">
                <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
                  <span className="flex items-center gap-1 text-white/90">
                    <ChevronLeft className="h-6 w-6" />
                    <span className="text-sm font-medium">Pass</span>
                  </span>
                </motion.div>
                <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05 }}>
                  <div className="h-16 w-16 rounded-2xl border-2 border-white/30 flex items-center justify-center">
                    <span className="text-white/50 text-xs">Swipe</span>
                  </div>
                </motion.div>
                <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}>
                  <span className="flex items-center gap-1 text-white/90">
                    <span className="text-sm font-medium">Next</span>
                    <ChevronRight className="h-6 w-6" />
                  </span>
                </motion.div>
              </div>
              {/* Down */}
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
                <span className="flex flex-col items-center gap-1 text-white/90">
                  <span className="text-sm font-medium">Comment</span>
                  <ChevronDown className="h-6 w-6" />
                </span>
              </motion.div>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="text-white/50 text-xs mt-2"
              >
                Tap anywhere to dismiss
              </motion.p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ CORNER SWIPE HINTS — appear on idle (only when tutorial not showing) ═══ */}
      <AnimatePresence>
        {currentItem && viewMode === "swipe" && showIdleHints && !showTutorialOverlay && (
          <>
            {/* Top — Save (centered in the card area) */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="pointer-events-none absolute left-0 right-0 top-16 z-40 flex justify-center"
            >
              <span className="flex items-center gap-1 rounded-full bg-card/80 border border-border/20 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm" style={{ textShadow: "0 1px 2px hsl(var(--background) / 0.5)" }}>
                <ChevronUp className="h-3 w-3" /> Profile
              </span>
            </motion.div>
            {/* Bottom — Share (centered in the card area, above dock) */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
              className="pointer-events-none absolute left-0 right-0 bottom-28 z-40 flex justify-center md:bottom-32"
            >
              <span className="flex items-center gap-1 rounded-full bg-card/80 border border-border/20 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm" style={{ textShadow: "0 1px 2px hsl(var(--background) / 0.5)" }}>
                <ChevronDown className="h-3 w-3" /> Comment
              </span>
            </motion.div>
            {/* Left — Pass (constrained inside content, not overlapping sidebar) */}
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.1 }}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-40 md:left-8"
            >
              <span className="flex items-center gap-1 rounded-full bg-card/80 border border-border/20 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm" style={{ textShadow: "0 1px 2px hsl(var(--background) / 0.5)" }}>
                <ChevronLeft className="h-3 w-3" /> Pass
              </span>
            </motion.div>
            {/* Right — Next */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.4, ease: "easeOut", delay: 0.15 }}
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 z-40 md:right-8"
            >
              <span className="flex items-center gap-1 rounded-full bg-card/80 border border-border/20 px-3 py-1.5 text-[11px] text-muted-foreground shadow-sm" style={{ textShadow: "0 1px 2px hsl(var(--background) / 0.5)" }}>
                Next <ChevronRight className="h-3 w-3" />
              </span>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Comment thread sheet (replaces the old Save→Smartboard picker). */}
      <FlowCommentSheet
        open={commentSheetOpen}
        onOpenChange={(o) => { setCommentSheetOpen(o); if (!o) setCommentItem(null); }}
        flowItemId={commentItem?.id ?? null}
        itemTitle={commentItem?.title}
        liked={commentItem ? engagement?.liked.has(commentItem.id) : undefined}
        likeCount={commentItem ? (engagement?.likes.get(commentItem.id) ?? 0) : undefined}
        commentCount={commentItem ? (engagement?.comments.get(commentItem.id) ?? 0) : undefined}
        onLike={commentItem ? () => performAction("like", undefined, commentItem) : undefined}
        onShare={commentItem ? () => performAction("share", undefined, commentItem) : undefined}
      />

      {/* Creator peek sheet (up-swipe / avatar tap). */}
      <FlowCreatorPeek
        open={peekOpen}
        onOpenChange={(o) => { setPeekOpen(o); if (!o) { setPeekCreatorId(null); setPeekInitial(null); } }}
        creatorId={peekCreatorId}
        initial={peekInitial ?? undefined}
      />

      {/* Add content dialog */}
      <Dialog open={addOpen} onOpenChange={(open) => {
        if (!open) {
          // If there's unsaved work, confirm before discarding.
          const hasDraft = pendingFiles.length > 0 || newTitle.trim() || newDesc.trim() || newLink.trim();
          if (hasDraft && !createFlowItem.isPending && !celebrating) {
            setConfirmDiscardOpen(true);
            return;
          }
          cancelUpload();
          resetPendingFiles();
          setShareStep("pick");
          setShowLinkField(false);
          setCelebrating(false);
        }
        setAddOpen(open);
      }}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[640px] max-h-[90vh] overflow-hidden p-0 gap-0 !flex flex-col">
          <div className="flex min-h-0 flex-1 flex-col bg-background">
            {/* Sticky header with stepper */}
            <div className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border px-5 pt-5 pb-3">
              <DialogHeader className="space-y-1">
                <DialogTitle className="text-lg">
                  {shareStep === "pick" && "Share to Flow"}
                  {shareStep === "caption" && "Title & caption"}
                  {shareStep === "confirm" && "Review"}
                </DialogTitle>
                <DialogDescription className="sr-only">Share a work to your Flow feed.</DialogDescription>
              </DialogHeader>
              {/* 3-dot stepper */}
              <div className="flex items-center gap-1.5 mt-3" role="tablist" aria-label="Share progress">
                {(["pick", "caption", "confirm"] as const).map((s, i) => {
                  const idx = ["pick", "caption", "confirm"].indexOf(shareStep);
                  const active = i === idx;
                  const done = i < idx;
                  return (
                    <span
                      key={s}
                      className={cn(
                        "h-1 rounded-full transition-all",
                        active ? "w-8 bg-primary" : done ? "w-4 bg-primary/60" : "w-4 bg-muted"
                      )}
                    />
                  );
                })}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">

              {(() => {
                // ---- Validation summary ----
                const trimmedTitle = newTitle.trim();
                const trimmedLinkRaw = newLink.trim();
                const linkProvided = trimmedLinkRaw.length > 0;
                let linkValid = true;
                if (linkProvided) {
                  try {
                    const u = new URL(/^https?:\/\//i.test(trimmedLinkRaw) ? trimmedLinkRaw : `https://${trimmedLinkRaw}`);
                    linkValid = !!u.hostname && u.hostname.includes(".");
                  } catch {
                    linkValid = false;
                  }
                }
                const fileCount = pendingFiles.length;
                const hasMedia = fileCount > 0 || linkProvided;
                const filesUploading = pendingFiles.some((f) => f.status === "uploading" || f.status === "stalled");
                const filesErrored = pendingFiles.filter((f) => f.status === "error");
                const noFileErrors = filesErrored.length === 0;
                const checks = [
                  { ok: hasMedia, label: fileCount > 1 ? `${fileCount} files attached` : "File or link attached" },
                  { ok: noFileErrors, label: filesErrored.length > 0 ? `Resolve ${filesErrored.length} file error${filesErrored.length > 1 ? "s" : ""}` : "All files uploaded cleanly" },
                  { ok: !linkProvided || linkValid, label: linkProvided ? "Link looks valid" : "Link looks valid (optional)" },
                  { ok: !filesUploading, label: "No active uploads" },
                ];
                const allValid = checks.every((c) => c.ok);
                const canPublish = allValid && !createFlowItem.isPending;
                const captionLen = newDesc.length;
                const captionWithinLimit = captionLen <= CAPTION_LIMIT;
                const titleValid = newTitle.trim().length > 0 && newTitle.length <= 80;
                // Step gating: pick needs media + no errors; caption needs a title + caption within limit.
                const pickValid = hasMedia && noFileErrors && !filesUploading;
                const captionValid = titleValid && captionWithinLimit;

                const goNext = () => {
                  if (shareStep === "pick" && pickValid) setShareStep("caption");
                  else if (shareStep === "caption" && captionValid) setShareStep("confirm");
                  else if (shareStep === "confirm" && canPublish) createFlowItem.mutate();
                };

                return (
                  <form
                    onSubmit={(e) => { e.preventDefault(); goNext(); }}
                    className="space-y-4"
                  >

                    {/* Pre-publish checks moved below the preview as a collapsible reminder. */}

                    {/* Live embed preview for later steps when no file is attached. */}
                    {shareStep !== "pick" && fileCount === 0 && newLink.trim() && (
                      <MediaLinkPreview url={newLink} />
                    )}

                    {/* Full-size media preview — used for later steps; step one has its own preview panel. */}
                    {shareStep !== "pick" && fileCount > 0 && (
                      <div className="space-y-2" role="list" aria-label="Files to share">
                        {pendingFiles.map((pf) => {
                          const isImg = pf.file.type.startsWith("image/");
                          const isVid = pf.file.type.startsWith("video/");
                          const isAud = pf.file.type.startsWith("audio/");
                          const showProgress = pf.status === "uploading" || pf.status === "stalled" || (pf.status === "done" && pf.progress > 0 && pf.progress < 100);
                          return (
                            <div
                              key={pf.id}
                              role="listitem"
                              className={cn(
                                "relative rounded-xl overflow-hidden border bg-background/40 group",
                                pf.status === "error" ? "border-destructive/40 bg-destructive/5" : "border-border",
                              )}
                            >
                              {isImg ? (
                                // Preview stills fill the card. Cover crops the edges instead of leaving bars.
                                <img src={pf.previewUrl} alt="" className="h-[420px] w-full object-cover bg-background" />
                              ) : isVid ? (
                                // Preview clips fill the same box as stills, so a tall video does not sit in side bars.
                                <video src={pf.previewUrl} className="h-[420px] w-full object-cover bg-background" controls playsInline />
                              ) : isAud ? (
                                <div className="px-4 py-5 bg-muted/30">
                                  <audio src={pf.previewUrl} controls className="w-full" />
                                </div>
                              ) : (
                                <div className="aspect-video flex items-center justify-center bg-muted/40 text-muted-foreground text-xs font-medium uppercase">
                                  {pf.file.name.split(".").pop()?.slice(0, 6) || "FILE"}
                                </div>
                              )}

                              {/* Floating remove button */}
                              <div className="absolute top-2 right-2 flex items-center gap-1">
                                {(pf.status === "error" || pf.status === "stalled") && (
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="secondary"
                                    className="h-7 w-7 rounded-full bg-background/80 backdrop-blur"
                                    aria-label="Retry"
                                    onClick={() => retryPendingFile(pf.id)}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="secondary"
                                  className="h-7 w-7 rounded-full bg-background/80 backdrop-blur hover:bg-destructive hover:text-destructive-foreground"
                                  aria-label="Remove file"
                                  disabled={createFlowItem.isPending}
                                  onClick={() => removePendingFile(pf.id)}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>

                              {/* Upload progress overlay */}
                              {showProgress && (
                                <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-background/90 to-transparent">
                                  <Progress value={pf.progress} className="h-1" />
                                </div>
                              )}
                              {pf.status === "error" && pf.error && (
                                <p className="absolute inset-x-0 bottom-0 px-3 py-1.5 text-[11px] text-destructive-foreground bg-destructive/90" role="alert">{pf.error}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {shareStep === "pick" && (
                      <div className="space-y-4">
                        {/* Visual icon picker — pick a vibe (music · video · photo) */}
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium mb-2 px-0.5">
                            Pick a vibe
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {CATEGORIES.map((cat) => {
                              const meta = CATEGORY_ICONS[cat];
                              const Icon = meta.Icon;
                              const active = newCategory === cat;
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => { setNewCategory(cat); resetPendingFiles(); }}
                                  aria-pressed={active}
                                  aria-label={meta.label}
                                  className={cn(
                                    "group flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl px-3 py-3 transition-all",
                                    "border bg-gradient-to-br text-center",
                                    active
                                      ? `border-primary/60 ${meta.tint} shadow-sm scale-[1.02]`
                                      : "border-border bg-muted/30 hover:bg-muted/60 text-muted-foreground"
                                  )}
                                >
                                  <Icon className="h-5 w-5 transition-transform group-hover:scale-110" strokeWidth={active ? 2.25 : 1.75} />
                                  <span className="text-[11px] font-medium capitalize">{meta.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Upload area — only when no link is being used as the primary embed */}
                        {!newLink.trim() && (
                          <div>
                            <input
                              ref={fileInputRef}
                              type="file"
                              multiple
                              accept={CATEGORY_UPLOAD_HINTS[newCategory]?.accept || "*/*"}
                              className="hidden"
                              onChange={(e) => { addPendingFiles(e.target.files); e.target.value = ""; }}
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              onDragEnter={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                dragCounterRef.current += 1;
                                if (e.dataTransfer.types.includes("Files")) setIsDragging(true);
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = "copy";
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                dragCounterRef.current -= 1;
                                if (dragCounterRef.current <= 0) {
                                  dragCounterRef.current = 0;
                                  setIsDragging(false);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                dragCounterRef.current = 0;
                                setIsDragging(false);
                                addPendingFiles(e.dataTransfer.files);
                              }}
                              aria-label="Upload files or drop here"
                              className={cn(
                                "w-full border-2 border-dashed rounded-2xl p-8 text-center transition-all",
                                isDragging
                                  ? "border-primary bg-primary/5 scale-[1.01]"
                                  : fileError
                                    ? "border-destructive/60 hover:border-destructive"
                                    : "border-border hover:border-primary/30"
                              )}
                            >
                              {isDragging ? (
                                <>
                                  <Upload className="h-7 w-7 text-primary mx-auto mb-2 animate-pulse" />
                                  <p className="text-sm text-primary font-medium">Drop files to upload</p>
                                </>
                              ) : (
                                <>
                                  <Upload className="h-7 w-7 text-muted-foreground mx-auto mb-2" />
                                  <p className="text-sm text-foreground font-medium">
                                    {fileCount > 0 ? "Add more files" : (CATEGORY_UPLOAD_HINTS[newCategory]?.hint || "Upload files")}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground/70 mt-1">Click or drag &amp; drop · multiple allowed</p>
                                </>
                              )}
                            </button>
                            {fileError && (
                              <p className="text-xs text-destructive mt-1.5 px-1" role="alert">{fileError}</p>
                            )}
                          </div>
                        )}

                        {/* File preview list — appears as soon as files are added */}
                        {fileCount > 0 && (
                          <div className="space-y-2" role="list" aria-label="Files to share">
                            {pendingFiles.map((pf) => {
                              const isImg = pf.file.type.startsWith("image/");
                              const isVid = pf.file.type.startsWith("video/");
                              const isAud = pf.file.type.startsWith("audio/");
                              const showProgress = pf.status === "uploading" || pf.status === "stalled" || (pf.status === "done" && pf.progress > 0 && pf.progress < 100);
                              return (
                                <div
                                  key={pf.id}
                                  role="listitem"
                                  className={cn(
                                    "relative rounded-xl overflow-hidden border bg-background/40 group",
                                    pf.status === "error" ? "border-destructive/40 bg-destructive/5" : "border-border",
                                  )}
                                >
                                  {isImg ? (
                                    // Same fill as the clip preview: the still covers the card.
                                    <img src={pf.previewUrl} alt="" className="h-[360px] w-full object-cover bg-background" />
                                  ) : isVid ? (
                                    // Same fill as the still preview: the clip covers the card instead of letterboxing.
                                    <video src={pf.previewUrl + "#t=0.1"} className="h-[360px] w-full object-cover bg-background" controls playsInline preload="metadata" />
                                  ) : isAud ? (
                                    <div className="px-4 py-5 bg-muted/30">
                                      <audio src={pf.previewUrl} controls className="w-full" />
                                    </div>
                                  ) : (
                                    <div className="aspect-video flex items-center justify-center bg-muted/40 text-muted-foreground text-xs font-medium uppercase">
                                      {pf.file.name.split(".").pop()?.slice(0, 6) || "FILE"}
                                    </div>
                                  )}

                                  <div className="absolute top-2 right-2 flex items-center gap-1">
                                    {(pf.status === "error" || pf.status === "stalled") && (
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="secondary"
                                        className="h-7 w-7 rounded-full bg-background/80 backdrop-blur"
                                        aria-label="Retry"
                                        onClick={() => retryPendingFile(pf.id)}
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="secondary"
                                      className="h-7 w-7 rounded-full bg-background/80 backdrop-blur hover:bg-destructive hover:text-destructive-foreground"
                                      aria-label="Remove file"
                                      disabled={createFlowItem.isPending}
                                      onClick={() => removePendingFile(pf.id)}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>

                                  {showProgress && (
                                    <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-background/90 to-transparent">
                                      <Progress value={pf.progress} className="h-1" />
                                    </div>
                                  )}
                                  {pf.status === "error" && pf.error && (
                                    <p className="absolute inset-x-0 bottom-0 px-3 py-1.5 text-[11px] text-destructive-foreground bg-destructive/90" role="alert">{pf.error}</p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Link / embed option — paste a Spotify / SoundCloud / Apple Music / YouTube / Vimeo URL */}
                        {fileCount === 0 && (
                          !showLinkField ? (
                            <button
                              type="button"
                              onClick={() => setShowLinkField(true)}
                              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors px-3 py-1.5 rounded-full border border-dashed border-border hover:border-primary/40"
                            >
                              <LinkIcon className="h-3 w-3" />
                              Or paste a link
                            </button>
                          ) : (
                            <div className="space-y-2">
                              <div className="relative">
                                <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
                                <Input
                                  autoFocus
                                  placeholder={CATEGORY_UPLOAD_HINTS[newCategory]?.linkPlaceholder || "Paste a link"}
                                  value={newLink}
                                  onChange={(e) => setNewLink(e.target.value)}
                                  className="rounded-xl pl-9 pr-9 text-sm"
                                />
                                <button
                                  type="button"
                                  aria-label="Remove link"
                                  onClick={() => { setNewLink(""); setShowLinkField(false); }}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              {newLink.trim() && <MediaLinkPreview url={newLink} />}
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {shareStep === "caption" && (
                      <div className="space-y-3">
                        {/* Title — name of the content */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                            Title
                          </label>
                          <Input
                            autoFocus
                            placeholder="Name your post"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value.slice(0, 80))}
                            maxLength={80}
                            className="rounded-xl text-sm"
                          />
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-muted-foreground">Required · shows as the post title</span>
                            <span className="text-[10px] tabular-nums text-muted-foreground">{newTitle.length}/80</span>
                          </div>
                        </div>

                        {/* Comment-bubble caption — this becomes the first comment on the post */}
                        <div className="relative rounded-2xl rounded-tl-sm border border-primary/30 bg-primary/5 p-3.5 shadow-sm">
                          <div className="absolute -top-2 left-3 px-1.5 py-0.5 rounded-md bg-background border border-primary/30 text-[10px] uppercase tracking-wider text-primary font-medium">
                            Your first comment
                          </div>
                          <Textarea
                            placeholder="Say something about it… a vibe, a story, a credit."
                            value={newDesc}
                            onChange={(e) => setNewDesc(e.target.value.slice(0, CAPTION_LIMIT))}
                            rows={4}
                            maxLength={CAPTION_LIMIT}
                            className="border-0 bg-transparent p-0 resize-none focus-visible:ring-0 text-sm shadow-none"
                          />
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-muted-foreground">Optional · shows as a comment bubble in Flow</span>
                            <span className={cn(
                              "text-[10px] tabular-nums",
                              captionLen > CAPTION_LIMIT - 30 ? "text-amber-500" : "text-muted-foreground"
                            )}>{captionLen}/{CAPTION_LIMIT}</span>
                          </div>
                        </div>

                        {/* Optional link toggle — hidden behind a chip so it stays minimal */}
                        {!showLinkField ? (
                          <button
                            type="button"
                            onClick={() => setShowLinkField(true)}
                            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors px-2.5 py-1.5 rounded-full border border-dashed border-border hover:border-primary/40"
                          >
                            <LinkIcon className="h-3 w-3" />
                            Add a link
                          </button>
                        ) : (
                          <div className="relative">
                            <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
                            <Input
                              autoFocus
                              placeholder="https://…"
                              value={newLink}
                              onChange={(e) => setNewLink(e.target.value)}
                              className="rounded-xl pl-9 pr-9 text-sm"
                            />
                            <button
                              type="button"
                              aria-label="Remove link"
                              onClick={() => { setNewLink(""); setShowLinkField(false); }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Collaborators — comma- or space-separated @handles.
                        Appended to the description as "with @x @y" at publish time. */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                            Collaborators
                          </label>
                          <Input
                            placeholder="@handle, @handle"
                            value={collaborators}
                            onChange={(e) => setCollaborators(e.target.value)}
                            className="rounded-xl text-sm"
                          />
                          <span className="text-[10px] text-muted-foreground">Optional · up to 5 · they're credited on the post</span>
                        </div>
                      </div>
                    )}

                    {shareStep === "confirm" && (
                      <div className="rounded-xl border border-border bg-background/40 p-3 space-y-2">
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Post details</p>
                        <div className="space-y-1.5 text-sm">
                          <div className="flex items-baseline gap-2">
                            <span className="text-muted-foreground text-xs w-20 shrink-0">Title</span>
                            <span className="text-foreground font-medium break-words">{newTitle.trim() || <span className="text-muted-foreground italic">— (untitled)</span>}</span>
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-muted-foreground text-xs w-20 shrink-0">Caption</span>
                            <span className="text-foreground break-words">{newDesc.trim() || <span className="text-muted-foreground italic">— (no comment)</span>}</span>
                          </div>
                          {newCreatorName.trim() && (
                            <div className="flex items-baseline gap-2">
                              <span className="text-muted-foreground text-xs w-20 shrink-0">Creator</span>
                              <span className="text-foreground break-words">{newCreatorName.trim()}</span>
                            </div>
                          )}
                          <div className="flex items-baseline gap-2">
                            <span className="text-muted-foreground text-xs w-20 shrink-0">Category</span>
                            <span className="text-foreground capitalize">{newCategory}</span>
                          </div>
                          {fileCount > 0 && (
                            <div className="flex items-baseline gap-2">
                              <span className="text-muted-foreground text-xs w-20 shrink-0">Files</span>
                              <span className="text-foreground">
                                {fileCount} item{fileCount > 1 ? "s" : ""} · publishes one Flow card per file
                              </span>
                            </div>
                          )}
                          {newLink.trim() && (
                            <div className="flex items-baseline gap-2">
                              <span className="text-muted-foreground text-xs w-20 shrink-0">Link</span>
                              <span className="text-foreground break-all">{newLink.trim()}</span>
                            </div>
                          )}
                        </div>

                        {/* Verified IP opt-in — toggling this publishes the row
                        with verification_status='pending' so an admin can
                        review + anchor it on Solana. Keeping the toggle here
                        (vs. forcing it on every post) keeps the share UX one-click. */}
                        <div className="mt-3 flex items-start gap-3 rounded-xl border border-border bg-muted/20 p-3">
                          <Switch
                            id="request-verify"
                            checked={requestVerify}
                            onCheckedChange={setRequestVerify}
                            className="mt-0.5"
                          />
                          <Label htmlFor="request-verify" className="flex-1 cursor-pointer space-y-0.5">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                              Anchor as Verified IP
                            </span>
                            <span className="block text-[11px] leading-snug text-muted-foreground">
                              Submits this work for admin review. Once approved it's hashed and recorded on Solana so you can prove authorship publicly.
                            </span>
                          </Label>
                        </div>
                      </div>
                    )}

                    {/* Pre-publish checks — collapsed by default. Surfaces a warning chip when something fails. */}
                    {shareStep === "confirm" && (
                      <details className="group rounded-xl border border-border bg-muted/20 [&_summary::-webkit-details-marker]:hidden" open={!allValid}>
                        <summary className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer list-none rounded-xl hover:bg-muted/40 transition-colors">
                          <div className="flex items-center gap-2 text-xs">
                            <span className={cn(
                              "h-4 w-4 rounded-full flex items-center justify-center shrink-0",
                              allValid ? "bg-primary/15 text-primary" : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            )}>
                              {allValid ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : <X className="h-2.5 w-2.5" strokeWidth={3} />}
                            </span>
                            <span className="font-medium text-foreground">
                              {allValid ? "Ready to publish" : "Needs your attention"}
                            </span>
                            <span className="text-muted-foreground">· {checks.filter((c) => c.ok).length}/{checks.length} checks</span>
                          </div>
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground group-open:hidden">Show</span>
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground hidden group-open:inline">Hide</span>
                        </summary>
                        <div className="px-3 pb-3 pt-1 space-y-1.5">
                          {checks.map((c) => (
                            <div key={c.label} className="flex items-center gap-2 text-sm">
                              <span className={cn(
                                "h-4 w-4 rounded-full flex items-center justify-center shrink-0",
                                c.ok ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                              )}>
                                {c.ok ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : <X className="h-2.5 w-2.5" strokeWidth={3} />}
                              </span>
                              <span className={c.ok ? "text-foreground" : "text-muted-foreground"}>{c.label}</span>
                            </div>
                          ))}
                          {!allValid && (
                            <p className="text-[11px] text-muted-foreground pt-1">Go back to fix the items above before publishing.</p>
                          )}
                        </div>
                      </details>
                    )}

                    {/* Aggregate publish progress (visible during the publish loop) */}
                    {publishingIndex && (
                      <div className="rounded-xl border border-border bg-muted/40 p-3" role="status" aria-live="polite">
                        <div className="flex items-center gap-2 text-xs text-foreground font-medium">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                          <span>Publishing file {publishingIndex.current} of {publishingIndex.total}…</span>
                        </div>
                      </div>
                    )}

                    {(() => {
                      const stepDisabled =
                        (shareStep === "pick" && !pickValid) ||
                        (shareStep === "caption" && !captionValid) ||
                        (shareStep === "confirm" && !canPublish) ||
                        createFlowItem.isPending;
                      const primaryLabel =
                        shareStep === "pick"
                          ? "Next"
                          : shareStep === "caption"
                            ? "Review"
                            : createFlowItem.isPending
                              ? (publishingIndex
                                ? `Publishing ${publishingIndex.current}/${publishingIndex.total}…`
                                : "Publishing…")
                              : fileCount > 1
                                ? `Publish ${fileCount} items`
                                : "Publish to Flow";
                      const back =
                        shareStep === "caption" ? "pick" : shareStep === "confirm" ? "caption" : null;
                      return (
                        <div className="sticky bottom-0 -mx-5 mt-6 border-t border-border bg-background/95 px-5 pb-1 pt-4 backdrop-blur">
                          <div className="flex items-center gap-2">
                            {back && (
                              <Button
                                type="button"
                                variant="outline"
                                className="rounded-full"
                                disabled={createFlowItem.isPending}
                                onClick={() => setShareStep(back)}
                              >
                                Back
                              </Button>
                            )}
                            <Button
                              type="submit"
                              className="flex-1 rounded-full"
                              disabled={stepDisabled}
                              aria-disabled={stepDisabled}
                            >
                              {primaryLabel}
                            </Button>
                            {shareStep === "pick" && (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-9 w-9 rounded-full text-primary"
                                    aria-label="Reward info"
                                  >
                                    <Sparkles className="h-4 w-4" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent side="top" align="end" className="w-60 text-xs">
                                  Earn <strong className="text-primary">+1 $RHOZE</strong> per share — adds to your XP and Creator Pass progress.
                                </PopoverContent>
                              </Popover>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </form>
                );
              })()}
            </div>
          </div>

          {/* Celebration overlay — fires when the post lands on the feed */}
          <AnimatePresence>
            {celebrating && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-background/95 backdrop-blur rounded-lg overflow-hidden"
              >
                {/* Confetti dots */}
                {Array.from({ length: 18 }).map((_, i) => {
                  const angle = (i / 18) * Math.PI * 2;
                  const dist = 120 + (i % 3) * 30;
                  const colors = ["bg-primary", "bg-amber-400", "bg-rose-400", "bg-emerald-400", "bg-sky-400"];
                  return (
                    <motion.span
                      key={i}
                      initial={{ x: 0, y: 0, opacity: 0, scale: 0.5 }}
                      animate={{
                        x: Math.cos(angle) * dist,
                        y: Math.sin(angle) * dist,
                        opacity: [0, 1, 0],
                        scale: [0.5, 1.2, 0.8],
                      }}
                      transition={{ duration: 1.4, ease: "easeOut", delay: i * 0.015 }}
                      className={cn("absolute h-2 w-2 rounded-full", colors[i % colors.length])}
                    />
                  );
                })}
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 14 }}
                  className="relative h-20 w-20 rounded-full bg-gradient-to-br from-primary to-rose-500 flex items-center justify-center shadow-xl shadow-primary/30"
                >
                  <Sparkles className="h-9 w-9 text-white" />
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 }}
                  className="mt-4 text-base font-display font-semibold text-foreground"
                >
                  It's on the Flow!
                </motion.p>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3 }}
                  className="text-xs text-muted-foreground mt-1"
                >
                  Everyone can see it now · +1 $RHOZE earned
                </motion.p>
              </motion.div>
            )}
          </AnimatePresence>
        </DialogContent>
      </Dialog>

      {/* Share to user dialog */}
      <FlowShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        item={shareItem}
      />

      {/* Discard-confirm — protects against accidentally losing an in-progress post */}
      <AlertDialog open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this post?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved files or text. If you close now, your draft will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                cancelUpload();
                resetPendingFiles();
                setNewTitle("");
                setNewDesc("");
                setNewLink("");
                setShareStep("pick");
                setShowLinkField(false);
                setCelebrating(false);
                setConfirmDiscardOpen(false);
                setAddOpen(false);
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default FlowModePage;
