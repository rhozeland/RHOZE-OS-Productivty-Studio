import { useState, useEffect, useRef } from "react";
import { useParams, Link, useSearchParams, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { uploadAndGetUrl, resolveStorageUrl } from "@/lib/storage-utils";
import { safeFileExt } from "@/lib/file-ext";
import { buildSmartboardFilePath, SMARTBOARD_BUCKET } from "@/lib/smartboard-paths";
import UploadFileMeta from "@/components/upload/UploadFileMeta";
import { MEDIA_ALLOWLIST } from "@/lib/upload-allowlist";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Plus,
  MessageSquare,
  UserPlus,
  StickyNote,
  Link2,
  ImageIcon,
  Send,
  X,
  Users,
  FileText,
  Share2,
  Edit3,
  Download,
  Check,
  Video,
  AudioLines,
  ExternalLink,
  Copy,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import BackgroundCustomizer from "@/components/smartboard/BackgroundCustomizer";
import SmartboardBackground from "@/components/smartboard/SmartboardBackground";
import ResizableItem from "@/components/smartboard/ResizableItem";
import CanvasInspector from "@/components/canvas/CanvasInspector";
import { PillDivider, PillTool, PillToolbar } from "@/components/canvas/PillToolbar";
import RemoveButton from "@/components/RemoveButton";
import { useAuthGate } from "@/components/AuthGateDialog";
import { spring } from "@/lib/motion";
import { SelectPill } from "@/components/motion/Tactile";

const SmartboardDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  // Resolve back navigation in priority order:
  //   1. router history state (set by callers like ProjectVision) — most reliable
  //      across SPA navigations and survives the back button.
  //   2. `?from=project:<id>` query param — fallback for direct links / shares.
  //   3. the boards index is the final default.
  const navState = (location.state ?? null) as { backTo?: string; backLabel?: string } | null;
  const fromParam = searchParams.get("from") ?? "";
  const projectFromMatch = /^project:([0-9a-fA-F-]{8,})$/.exec(fromParam);
  const backHref =
    navState?.backTo ??
    (projectFromMatch ? `/projects/${projectFromMatch[1]}` : "/smartboards");
  const backLabel = navState?.backLabel ?? (projectFromMatch ? "Back to project" : "Back to boards");
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMsg, setChatMsg] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [editMode, setEditMode] = useState(false);
  const [tag, setTag] = useState("all");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  // Add-to-board now has 4 surfaces: note, link, upload (auto-detect image/
  // video/audio), and "from Flow" (pull from your liked/saved Flow items).
  // PDF, manual title, and the cross-post-to-Flow checkbox are gone.
  const [itemType, setItemType] = useState<"note" | "link" | "upload" | "flow">("note");
  const [itemContent, setItemContent] = useState("");
  const [itemLink, setItemLink] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  // Tracks the allowlist verdict from <UploadFileMeta>; null while no file is selected.
  const [uploadOk, setUploadOk] = useState<boolean | null>(null);
  const [selectedFlowItemId, setSelectedFlowItemId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { requireAuth } = useAuthGate();
  // Canvas selection: one card at a time opens the inspector.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Card colour has no column on board items, so it is kept for this visit only.
  const [tints, setTints] = useState<Record<string, string>>({});
  const pendingEdit = useRef<{ id: string; patch: { title?: string | null; content?: string | null } } | null>(null);
  const editTimer = useRef<number | null>(null);

  const flushEdit = () => {
    if (editTimer.current) { window.clearTimeout(editTimer.current); editTimer.current = null; }
    const pending = pendingEdit.current;
    pendingEdit.current = null;
    if (!pending) return;
    supabase.from("smartboard_items").update(pending.patch).eq("id", pending.id).then(({ error }) => {
      if (error) toast.error("That change couldn’t be saved. Please try again.");
    });
  };
  // Save whatever is still waiting when leaving the board.
  useEffect(() => flushEdit, []);

  /** Live edit from the inspector: the card updates on every keystroke, the save is debounced. */
  const editItem = (itemId: string, patch: { title?: string; text?: string; color?: string }) => {
    if (patch.color !== undefined) setTints((prev) => ({ ...prev, [itemId]: patch.color! }));
    const dbPatch: { title?: string | null; content?: string | null } = {};
    if (patch.title !== undefined) dbPatch.title = patch.title || null;
    if (patch.text !== undefined) dbPatch.content = patch.text || null;
    if (Object.keys(dbPatch).length === 0) return;
    queryClient.setQueryData(["smartboard-items", id], (prev: any[] | undefined) =>
      prev?.map((it) => (it.id === itemId ? { ...it, ...dbPatch } : it)));
    if (pendingEdit.current && pendingEdit.current.id !== itemId) flushEdit();
    pendingEdit.current = { id: itemId, patch: { ...(pendingEdit.current?.patch ?? {}), ...dbPatch } };
    if (editTimer.current) window.clearTimeout(editTimer.current);
    editTimer.current = window.setTimeout(flushEdit, 400);
  };

  const { data: board } = useQuery({
    queryKey: ["smartboard", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("smartboards").select("*").eq("id", id!).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: items } = useQuery({
    queryKey: ["smartboard-items", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("smartboard_items")
        .select("*")
        .eq("smartboard_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      // Signed URLs in `file_url` expire after 1 hour. Re-sign them in
      // parallel at fetch time so cards never render broken images. Items
      // without a file_url (notes, links) pass through untouched.
      const rows = data ?? [];
      const resolved = await Promise.all(
        rows.map(async (item) => {
          if (!item.file_url) return item;
          const fresh = await resolveStorageUrl(item.file_url);
          return fresh === item.file_url ? item : { ...item, file_url: fresh };
        }),
      );
      return resolved;
    },
    // Signed URLs live for 1 hour; refetch every 30 minutes so we always
    // have a fresh URL well before expiry.
    staleTime: 30 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
  });

  const { data: members } = useQuery({
    queryKey: ["smartboard-members", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("smartboard_members").select("*").eq("smartboard_id", id!);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: chatMessages } = useQuery({
    queryKey: ["smartboard-chat", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("smartboard_messages")
        .select("*")
        .eq("smartboard_id", id!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!id) return;
    const channel = supabase
      .channel(`smartboard-chat-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "smartboard_messages", filter: `smartboard_id=eq.${id}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["smartboard-chat", id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, queryClient]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    if (board) {
      setEditTitle(board.title);
      setEditDesc(board.description || "");
    }
  }, [board]);

  // Pull the user's liked + saved Flow items so they can re-use them as
  // smartboard memories. Only loaded once the "From Flow" tab is opened.
  const { data: flowMemories } = useQuery({
    queryKey: ["flow-memories", user?.id],
    queryFn: async () => {
      const { data: interactions, error: iErr } = await supabase
        .from("flow_interactions")
        .select("flow_item_id, action, created_at")
        .eq("user_id", user!.id)
        .in("action", ["like", "save"])
        .order("created_at", { ascending: false })
        .limit(60);
      if (iErr) throw iErr;
      const ids = Array.from(new Set((interactions ?? []).map((i: any) => i.flow_item_id)));
      if (ids.length === 0) return [];
      const { data: items, error: fErr } = await supabase
        .from("flow_items")
        .select("id, title, description, content_type, file_url, link_url, category, creator_name")
        .in("id", ids);
      if (fErr) throw fErr;
      return items ?? [];
    },
    enabled: !!user && addOpen && itemType === "flow",
  });

  const addItem = useMutation({
    mutationFn: async () => {
      let fileUrl: string | null = null;
      let resolvedType: string = itemType;
      let resolvedContent: string | null = itemContent || null;
      let resolvedLink: string | null = null;

      if (itemType === "upload") {
        if (!imageFile) throw new Error("Pick a file to upload.");
        if (uploadOk === false) throw new Error("This file type isn't allowed by upload policy.");
        // Auto-detect content_type from MIME (image / video / audio).
        const mime = imageFile.type || "";
        if (mime.startsWith("image/")) resolvedType = "image";
        else if (mime.startsWith("video/")) resolvedType = "video";
        else if (mime.startsWith("audio/")) resolvedType = "audio";
        else throw new Error("Only images, video, and audio uploads are supported.");
        const path = buildSmartboardFilePath(id!, user!.id, imageFile, { kind: "item" });
        const { url, error: uploadErrMsg } = await uploadAndGetUrl(SMARTBOARD_BUCKET, path, imageFile);
        if (uploadErrMsg) throw new Error(uploadErrMsg);
        fileUrl = url;
      } else if (itemType === "link") {
        if (!itemLink.trim()) throw new Error("Paste a link to add.");
        resolvedType = "link";
        resolvedLink = itemLink.trim();
      } else if (itemType === "flow") {
        const memory = (flowMemories ?? []).find((f: any) => f.id === selectedFlowItemId);
        if (!memory) throw new Error("Pick a Flow memory to add.");
        resolvedType = memory.content_type === "text" ? (memory.link_url ? "link" : "note") : memory.content_type;
        resolvedContent = memory.description || null;
        resolvedLink = memory.link_url || null;
        fileUrl = memory.file_url || null;
      } else if (itemType === "note") {
        if (!itemContent.trim()) throw new Error("Write something for your note.");
      }

      const { error } = await supabase.from("smartboard_items").insert({
        smartboard_id: id!,
        user_id: user!.id,
        content_type: resolvedType,
        title: null,
        content: resolvedContent,
        link_url: resolvedLink,
        file_url: fileUrl,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["smartboard-items", id] });
      setAddOpen(false);
      setItemContent("");
      setItemLink("");
      setImageFile(null);
      setUploadOk(null);
      setSelectedFlowItemId(null);
      toast.success("Added to board");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from("smartboard_items").delete().eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["smartboard-items", id] }),
  });

  const updateBoard = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("smartboards").update({
        title: editTitle,
        description: editDesc || null,
      }).eq("id", id!);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["smartboard", id] });
      setAboutOpen(false);
      toast.success("Board updated!");
    },
  });

  const sendChat = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("smartboard_messages").insert({
        smartboard_id: id!,
        user_id: user!.id,
        content: chatMsg,
      });
      if (error) throw error;
    },
    onSuccess: () => setChatMsg(""),
    onError: (e: any) => toast.error(e.message),
  });

  const inviteMember = useMutation({
    mutationFn: async () => {
      const { data: profiles, error: pErr } = await supabase
        .from("profiles")
        .select("user_id, display_name")
        .ilike("display_name", `%${inviteEmail}%`)
        .limit(1);
      if (pErr) throw pErr;
      if (!profiles || profiles.length === 0) throw new Error("User not found");
      const { error } = await supabase.from("smartboard_members").insert({
        smartboard_id: id!,
        user_id: profiles[0].user_id,
        role: inviteRole,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["smartboard-members", id] });
      setInviteOpen(false);
      setInviteEmail("");
      toast.success("Member invited!");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const isOwner = board?.user_id === user?.id;
  const selectedItem = selectedId ? items?.find((it) => it.id === selectedId) : undefined;

  if (!board) return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );

  const getContentIcon = (type: string) => {
    switch (type) {
      case "image": return <ImageIcon className="h-3.5 w-3.5 text-primary" />;
      case "link": return <Link2 className="h-3.5 w-3.5 text-primary" />;
      case "video": return <Video className="h-3.5 w-3.5 text-primary" />;
      case "audio": return <AudioLines className="h-3.5 w-3.5 text-primary" />;
      default: return <StickyNote className="h-3.5 w-3.5 text-primary" />;
    }
  };

  const boardTags = Array.from(new Set((items ?? []).map((item) => item.content_type).filter(Boolean)));
  const visibleItems = (items ?? []).filter((item) => tag === "all" || item.content_type === tag);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="p-4 md:p-6">
          <div className="flex items-center gap-3 mb-3">
            <Link to={backHref} aria-label={backLabel} title={backLabel}>
              <Button variant="outline" size="icon" className="rounded-full h-9 w-9">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <h1 className="font-display text-xl md:text-2xl font-bold text-foreground flex-1 text-center md:text-left">
              {editMode ? "Edit Mode" : board.title}
            </h1>
          </div>

          {/* Action strip */}
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => setAboutOpen(true)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              title="About"
            >
              <FileText className="h-5 w-5" />
            </button>
            <button
              onClick={async () => {
                if (!board.is_public) {
                  await supabase.from("smartboards").update({ is_public: true }).eq("id", id!);
                  queryClient.invalidateQueries({ queryKey: ["smartboard", id] });
                }
                const url = `${window.location.origin}/boards/${id}`;
                navigator.clipboard.writeText(url);
                toast.success(board.is_public ? "Share link copied!" : "Board made public & link copied!");
              }}
              className="text-muted-foreground hover:text-foreground transition-colors"
              title="Copy share link"
            >
              <Share2 className="h-5 w-5" />
            </button>
            {isOwner && (
              <BackgroundCustomizer
                boardId={id!}
                currentColor={board.background_color}
                currentUrl={board.background_url}
                currentBlur={board.background_blur ?? 0}
                currentOpacity={board.background_opacity ?? 100}
                onUpdate={() => queryClient.invalidateQueries({ queryKey: ["smartboard", id] })}
              />
            )}
            {isOwner && (
              <button
                onClick={() => setEditMode(!editMode)}
                className={`transition-colors ${editMode ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                title="Edit"
              >
                <Edit3 className="h-5 w-5" />
              </button>
            )}
            <button className="text-muted-foreground hover:text-foreground transition-colors" title="Download">
              <Download className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {members && members.length > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              <span>{members.length + 1}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isOwner && (
            <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
              <DialogContent>
                <DialogHeader><DialogTitle>Invite Collaborator</DialogTitle></DialogHeader>
                <form onSubmit={(e) => { e.preventDefault(); if (inviteEmail.trim()) inviteMember.mutate(); }} className="space-y-4">
                  <Input placeholder="Search by display name..." value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                  <Select value={inviteRole} onValueChange={setInviteRole}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="viewer">Viewer</SelectItem>
                      <SelectItem value="editor">Editor</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button type="submit" className="w-full rounded-full">Send Invite</Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogContent>
              <DialogHeader><DialogTitle>Add to Board</DialogTitle></DialogHeader>
              {/* Content type tabs — condensed from 6 (note/link/img/vid/audio/pdf)
                  down to 4: note, link, upload (auto-detects), from Flow. */}
              <div className="flex gap-2 mb-4 flex-wrap">
                {([
                  { type: "note", label: "Note", Icon: StickyNote },
                  { type: "link", label: "Link", Icon: Link2 },
                  { type: "upload", label: "Upload", Icon: ImageIcon },
                  { type: "flow", label: "From Flow", Icon: Send },
                ] as const).map(({ type, label, Icon }) => (
                  <Button
                    key={type}
                    variant={itemType === type ? "default" : "outline"}
                    size="sm"
                    className="rounded-full"
                    onClick={() => {
                      setItemType(type);
                      setImageFile(null);
                      setUploadOk(null);
                      setItemLink("");
                      setSelectedFlowItemId(null);
                    }}
                  >
                    <Icon className="mr-1 h-4 w-4" />
                    {label}
                  </Button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); addItem.mutate(); }} className="space-y-4">
                {itemType === "note" && (
                  <Textarea placeholder="Write your note..." value={itemContent} onChange={(e) => setItemContent(e.target.value)} rows={5} autoFocus />
                )}

                {itemType === "link" && (
                  <Input placeholder="https://..." value={itemLink} onChange={(e) => setItemLink(e.target.value)} autoFocus />
                )}

                {itemType === "upload" && (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/*,audio/*"
                      className="hidden"
                      onChange={(e) => { setImageFile(e.target.files?.[0] || null); setUploadOk(null); }}
                    />
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-primary/30 transition-colors"
                    >
                      {imageFile ? (
                        <div className="flex items-center justify-center gap-2">
                          <Check className="h-4 w-4 text-primary" />
                          <span className="text-sm text-foreground truncate max-w-[220px]">{imageFile.name}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-center gap-3 mb-2 text-muted-foreground">
                            <ImageIcon className="h-6 w-6" />
                            <Video className="h-6 w-6" />
                            <AudioLines className="h-6 w-6" />
                          </div>
                          <p className="text-sm text-muted-foreground">Upload image, video, or audio</p>
                          <p className="text-xs text-muted-foreground/60 mt-1">Up to 20MB</p>
                        </>
                      )}
                    </div>
                    {imageFile && id && user && (
                      <UploadFileMeta
                        file={imageFile}
                        path={buildSmartboardFilePath(id, user.id, imageFile, { kind: "item" })}
                        allow={MEDIA_ALLOWLIST}
                        onValidation={(ok) => setUploadOk(ok)}
                      />
                    )}
                  </div>
                )}

                {itemType === "flow" && (
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-border divide-y divide-border">
                    {!flowMemories ? (
                      <p className="p-4 text-sm text-muted-foreground">Loading your Flow memories…</p>
                    ) : flowMemories.length === 0 ? (
                      <p className="p-6 text-sm text-muted-foreground text-center">
                        Nothing saved yet. Like or save items in Flow Mode and they'll show up here.
                      </p>
                    ) : (
                      flowMemories.map((m: any) => {
                        const isPicked = selectedFlowItemId === m.id;
                        return (
                          <button
                            type="button"
                            key={m.id}
                            onClick={() => setSelectedFlowItemId(m.id)}
                            className={`flex w-full items-center gap-3 p-3 text-left transition-colors ${isPicked ? "bg-primary/10" : "hover:bg-muted/50"}`}
                          >
                            <div className="h-10 w-10 rounded-lg bg-muted shrink-0 overflow-hidden flex items-center justify-center">
                              {m.file_url && m.content_type === "image" ? (
                                <img src={m.file_url} alt="" className="h-full w-full object-cover" />
                              ) : m.content_type === "video" ? (
                                <Video className="h-4 w-4 text-muted-foreground" />
                              ) : m.content_type === "audio" ? (
                                <AudioLines className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <StickyNote className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-foreground truncate">{m.title}</p>
                              {m.creator_name && (
                                <p className="text-xs text-muted-foreground truncate">by {m.creator_name}</p>
                              )}
                            </div>
                            {isPicked && <Check className="h-4 w-4 text-primary shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full rounded-full"
                  disabled={
                    addItem.isPending ||
                    (itemType === "upload" && (!imageFile || uploadOk === false)) ||
                    (itemType === "flow" && !selectedFlowItemId)
                  }
                >
                  {addItem.isPending ? "Adding…" : "Add to Board"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <SmartboardBackground
        color={board.background_color}
        url={board.background_url}
        blur={board.background_blur ?? 0}
        opacity={board.background_opacity ?? 100}
        className="rounded-2xl p-4"
      >
      <div className={`grid gap-4 pb-20 ${chatOpen ? "grid-cols-1 lg:grid-cols-3" : "grid-cols-1"}`} onClick={() => setSelectedId(null)}>
        {/* Multi-modal masonry grid */}
        <div className={chatOpen ? "lg:col-span-2" : ""}>
          {boardTags.length > 0 && (
            <div className="mb-4 flex max-w-full gap-2 overflow-x-auto" role="group" aria-label="Board tags">
              <SelectPill active={tag === "all"} layoutId="smartboard-tag" onClick={() => setTag("all")}>All</SelectPill>
              {boardTags.map((type) => (
                <SelectPill key={type} active={tag === type} layoutId="smartboard-tag" onClick={() => setTag(type)} className="capitalize">
                  {type}
                </SelectPill>
              ))}
            </div>
          )}
          {(!items || items.length === 0) ? (
            <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl bg-muted/20 border border-border">
              <StickyNote className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <p className="text-foreground font-medium">This board is empty</p>
              <p className="text-sm text-muted-foreground mt-1">Add notes, links, images, or media to get started</p>
            </div>
          ) : (
            <div className={editMode ? "flex flex-wrap gap-3" : "columns-2 md:columns-3 gap-3 space-y-3"}>
              <AnimatePresence>
                {visibleItems.map((item, i) => {
                  const isImage = item.content_type === "image" && item.file_url;
                  const isVideo = item.content_type === "video" && item.file_url;
                  const isAudio = item.content_type === "audio" && item.file_url;
                  const isPdf = item.content_type === "pdf" && item.file_url;
                  // A resized card has a fixed frame. The picture or clip fills that frame.
                  const sized = Boolean(item.item_width && item.item_height);
                  const mediaClass = sized
                    ? "absolute inset-0 h-full w-full object-cover"
                    : "block w-full h-auto object-cover";
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ ...spring, delay: Math.min(i, 12) * 0.03 }}
                      className={editMode ? "" : "break-inside-avoid"}
                    >
                      <ResizableItem
                        itemId={item.id}
                        initialWidth={item.item_width}
                        initialHeight={item.item_height}
                        editMode={editMode}
                        selected={selectedId === item.id}
                        canEdit={item.user_id === user?.id}
                        onSelect={() => setSelectedId(item.id)}
                        tint={tints[item.id]}
                        className="group relative rounded-xl overflow-hidden bg-card border border-border shadow-sm hover:shadow-md transition-shadow"
                      >
                      {isImage && (
                        <div className={sized ? "relative h-full" : "relative"}>
                          <img
                            src={item.file_url!}
                            alt={item.title || ""}
                            className={mediaClass}
                            loading="lazy"
                            onError={(e) => {
                              // Hide the broken image icon — leaves the title
                              // overlay visible so the card still reads cleanly.
                              (e.currentTarget as HTMLImageElement).style.visibility = "hidden";
                            }}
                          />
                          {item.title && (
                            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-foreground/60 to-transparent p-3">
                              <span className="text-card text-sm font-medium">{item.title}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {isVideo && (
                        <div className={sized ? "flex h-full flex-col" : "relative"}>
                          {/* Same fill as the still: a resized card covers the frame instead of sitting in bars. */}
                          <video
                            src={item.file_url!}
                            className={sized ? "min-h-0 w-full flex-1 object-cover" : "block w-full h-auto object-cover"}
                            controls
                            preload="metadata"
                            playsInline
                          />
                          {item.title && (
                            <div className="p-3 pt-1">
                              <span className="text-sm font-medium text-foreground">{item.title}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {isAudio && (
                        <div className="p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                              <AudioLines className="h-5 w-5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Audio</span>
                              {item.title && <h3 className="font-display font-semibold text-foreground text-sm truncate">{item.title}</h3>}
                            </div>
                          </div>
                          <audio src={item.file_url!} controls className="w-full h-10" preload="metadata" />
                        </div>
                      )}

                      {isPdf && (
                        <div className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <FileText className="h-4 w-4 text-destructive" />
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">PDF</span>
                          </div>
                          {item.title && <h3 className="font-display font-semibold text-foreground text-sm mb-2">{item.title}</h3>}
                          <a href={item.file_url!} target="_blank" rel="noopener noreferrer"
                            className="flex items-center gap-1 text-xs text-primary hover:underline">
                            <ExternalLink className="h-3 w-3" /> Open PDF
                          </a>
                        </div>
                      )}

                      {!isImage && !isVideo && !isAudio && !isPdf && (
                        <div className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            {getContentIcon(item.content_type)}
                            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                              {item.content_type}
                            </span>
                          </div>
                          {item.title && (
                            <h3 className="font-display font-semibold text-foreground text-sm leading-snug mb-1">
                              {item.title}
                            </h3>
                          )}
                          {item.content && (
                            <p className="text-sm text-muted-foreground leading-relaxed line-clamp-6">{item.content}</p>
                          )}
                          {item.link_url && (
                            <a href={item.link_url} target="_blank" rel="noopener noreferrer"
                              className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline truncate">
                              <ExternalLink className="h-3 w-3 flex-shrink-0" /> {item.link_url}
                            </a>
                          )}
                        </div>
                      )}

                      {/* Edit mode overlay */}
                      {editMode && item.user_id === user?.id && (
                        <div className="absolute inset-0 z-10 bg-foreground/10 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                          <RemoveButton
                            onRemove={() => deleteItem.mutate(item.id)}
                            label="Remove from board"
                            className="pointer-events-auto h-9 w-9 shadow-md"
                          />
                        </div>
                      )}

                      {/* Normal delete button */}
                      {!editMode && item.user_id === user?.id && (
                        <RemoveButton
                          onRemove={() => deleteItem.mutate(item.id)}
                          label="Remove from board"
                          className="absolute right-2 top-2 z-10 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                        />
                      )}
                      </ResizableItem>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Chat panel */}
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={spring}
            onClick={(e) => e.stopPropagation()}
            className="rounded-2xl bg-card border border-border flex flex-col overflow-hidden lg:col-span-1"
            style={{ height: "60vh" }}
          >
            <div className="border-b border-border px-4 py-3 flex items-center justify-between">
              <h3 className="font-display font-semibold text-foreground text-sm">Board Chat</h3>
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full" onClick={() => setChatOpen(false)}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatMessages?.map((msg: any) => (
                <div key={msg.id} className={`flex flex-col ${msg.user_id === user?.id ? "items-end" : "items-start"}`}>
                  <span className="text-[10px] text-muted-foreground mb-0.5">
                    {msg.user_id === user?.id ? "You" : "Member"}
                  </span>
                  <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                    msg.user_id === user?.id ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                  }`}>
                    {msg.content}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form
              onSubmit={(e) => { e.preventDefault(); if (chatMsg.trim()) sendChat.mutate(); }}
              className="border-t border-border p-3 flex gap-2"
            >
              <Input value={chatMsg} onChange={(e) => setChatMsg(e.target.value)} placeholder="Message..." className="flex-1 rounded-full" />
              <Button type="submit" size="icon" className="rounded-full" disabled={!chatMsg.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </motion.div>
        )}
      </div>
      </SmartboardBackground>

      {/* About / Edit Info overlay */}
      <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
        <DialogContent className="max-w-sm">
          <div className="text-center mb-4">
            <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            <span className="text-xs uppercase tracking-widest text-muted-foreground font-medium">ABOUT</span>
          </div>
          {isOwner ? (
            <form onSubmit={(e) => { e.preventDefault(); updateBoard.mutate(); }} className="space-y-4">
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="font-display font-bold text-lg"
                placeholder="Title of concept"
              />
              <Textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Description (optional)"
                rows={3}
              />
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Items</span>
                <span>{items?.length || 0}</span>
              </div>
              <Button type="submit" className="w-full rounded-full">Confirm</Button>
            </form>
          ) : (
            <div className="space-y-3">
              <h2 className="font-display font-bold text-lg text-foreground">{board.title}</h2>
              {board.description && <p className="text-sm text-muted-foreground">{board.description}</p>}
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Items</span>
                <span>{items?.length || 0}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Floating tools: one black pill, bottom-center */}
      <PillToolbar label="Board tools">
        <PillTool
          icon={Plus} label="Add" text groupId="smartboard-tools"
          onClick={() => { if (requireAuth("Sign in to add to this board")) setAddOpen(true); }}
        />
        <PillTool
          icon={MessageSquare} label="Chat" text groupId="smartboard-tools"
          active={chatOpen && !editMode} onClick={() => setChatOpen(!chatOpen)}
        />
        {isOwner && <PillTool icon={UserPlus} label="Invite" groupId="smartboard-tools" onClick={() => setInviteOpen(true)} />}
        {isOwner && (
          <PillTool
            icon={Edit3} label="Edit" text={editMode} groupId="smartboard-tools"
            active={editMode} onClick={() => setEditMode(!editMode)}
          />
        )}
        {editMode && (
          <>
            <PillDivider />
            <motion.span layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={spring} className="whitespace-nowrap px-2 text-xs text-white/70">
              Resize or remove items
            </motion.span>
            <PillTool icon={Check} label="Done" text groupId="smartboard-tools" onClick={() => setEditMode(false)} />
          </>
        )}
      </PillToolbar>

      <CanvasInspector
        targetId={selectedItem && selectedItem.user_id === user?.id ? selectedItem.id : null}
        label={selectedItem?.content_type}
        title={selectedItem?.title ?? ""}
        text={selectedItem?.content ?? ""}
        color={selectedItem ? tints[selectedItem.id] ?? "" : ""}
        onChange={(patch) => selectedItem && editItem(selectedItem.id, patch)}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
};

export default SmartboardDetailPage;
