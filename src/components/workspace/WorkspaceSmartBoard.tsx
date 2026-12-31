import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TransformWrapper, TransformComponent, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { ImagePlus, Link2, StickyNote, Plus, Minus, RotateCcw, Grip, LayoutGrid, MousePointer2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SelectionFrame from "@/components/canvas/SelectionFrame";
import CanvasInspector from "@/components/canvas/CanvasInspector";
import { PillToolbar, PillTool, PillDivider } from "@/components/canvas/PillToolbar";
import RemoveButton from "@/components/RemoveButton";
import { resizeRect, trackPointer, type ResizeDir } from "@/lib/canvas-geometry";
import { addBoardInspiration, BOARD_SIZE, boardRect, canEditWorkspaceBoard, inspirationUrl, loadBoardItems, loadWorkspaceBoards, type BoardItem } from "@/lib/workspace-smartboard";
import type { WorkspaceProject } from "@/lib/workspace-projects";

export function WorkspaceSmartBoard({ project, editable }: { project: WorkspaceProject; editable: boolean }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [activeBoard, setActiveBoard] = useState<string | null>(null);
  const [view, setView] = useState<"gallery" | "canvas">("gallery");
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; text: string } | null>(null);
  const [add, setAdd] = useState<"note" | "link" | "upload" | null>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [zoom, setZoom] = useState(1);
  const transform = useRef<ReactZoomPanPinchRef>(null);
  const boards = useQuery({ queryKey: ["workspace-smartboards", project.kind, project.id], queryFn: () => loadWorkspaceBoards(project) });
  const board = boards.data?.find((b) => b.id === activeBoard) ?? boards.data?.[0];
  const canEdit = canEditWorkspaceBoard(editable, board?.user_id, user?.id);
  const items = useQuery({ queryKey: ["smartboard-items", board?.id], enabled: !!board, queryFn: () => loadBoardItems(board!.id), staleTime: 30 * 60 * 1000, refetchInterval: 30 * 60 * 1000 });
  const refresh = () => client.invalidateQueries({ queryKey: ["smartboard-items", board?.id] });
  const failed = (e: unknown) => toast.error((e as Error).message || "That change couldn't be saved.");
  useEffect(() => { setSelected(null); setDraft(null); }, [board?.id]);
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_workspace_smartboard", { _kind: project.kind, _project_id: project.id });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => { setActiveBoard(id); client.invalidateQueries({ queryKey: ["workspace-smartboards", project.kind, project.id] }); client.invalidateQueries({ queryKey: ["project-smartboards", project.id] }); }, onError: failed,
  });
  const adding = useMutation({
    mutationFn: () => addBoardInspiration(board!.id, user!.id, { kind: add!, title, text, file }, items.data?.length ?? 0),
    onSuccess: () => { refresh(); setAdd(null); setText(""); setTitle(""); setFile(undefined); toast.success("Added to SmartBoard."); }, onError: failed,
  });
  const change = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<BoardItem> }) => {
      const { error } = await supabase.from("smartboard_items").update(patch).eq("id", id).eq("smartboard_id", board!.id).eq("user_id", user!.id);
      if (error) throw error;
    }, onSuccess: () => { refresh(); setDraft(null); }, onError: failed,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("smartboard_items").delete().eq("id", id).eq("smartboard_id", board!.id).eq("user_id", user!.id);
      if (error) throw error;
    }, onSuccess: () => { setSelected(null); setDraft(null); refresh(); }, onError: failed,
  });
  const target = items.data?.find((i) => i.id === selected);
  const openAdd = (kind: "note" | "link" | "upload") => { setText(""); setTitle(""); setFile(undefined); setAdd(kind); };
  const pick = (item: BoardItem) => { if (draft) { toast.info("Save your card changes first."); return; } setSelected(item.id); };
  const busy = adding.isPending || change.isPending || remove.isPending;

  return (
    <section aria-label="Project SmartBoard" className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-2xl font-medium">SmartBoard</h2><p className="mt-1 text-sm text-muted-foreground">Collect the feeling. Shape the idea.</p></div>
        {board && <div role="group" aria-label="SmartBoard view" className="glass flex rounded-full p-1">
          {(["gallery", "canvas"] as const).map((mode) => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)} className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm ${view === mode ? "bg-primary text-primary-foreground" : "text-foreground"}`}>
            {mode === "gallery" ? <LayoutGrid className="h-4 w-4" /> : <MousePointer2 className="h-4 w-4" />}{mode === "gallery" ? "Gallery" : "Canvas"}
          </button>)}
        </div>}
      </div>
      {boards.isLoading ? <div className="glass h-64 animate-pulse rounded-3xl" aria-label="Loading SmartBoard" /> : boards.isError ? <p role="alert">SmartBoards couldn't load. <button onClick={() => boards.refetch()} className="underline">Try again</button></p> : !board ? (
        <div className="rz-profile-panel flex min-h-72 flex-col items-center justify-center gap-3 rounded-3xl p-6 text-center">
          <ImagePlus className="h-10 w-10 text-muted-foreground" /><h3 className="text-xl">A home for your inspiration</h3>
          <p className="max-w-sm text-sm text-muted-foreground">Pictures, videos, links and notes. Browse them as a gallery, or arrange them on your canvas.</p>
          {editable && project.kind !== "draft" ? <Button className="rounded-full" disabled={create.isPending} onClick={() => create.mutate()}><Plus className="h-4 w-4" />{create.isPending ? "Creating…" : "Create SmartBoard"}</Button> : <p className="text-sm text-muted-foreground">{project.kind === "draft" ? "Save a project first to add a SmartBoard." : "The creator hasn't shared a SmartBoard here yet."}</p>}
        </div>
      ) : <>
        {(boards.data?.length ?? 0) > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Project boards">{boards.data?.map((b) => <button key={b.id} aria-pressed={b.id === board.id} className="glass min-h-11 rounded-full px-4 text-sm" onClick={() => { if (!draft) setActiveBoard(b.id); }}>{b.title}</button>)}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{items.data?.length ?? 0} references · {board.is_public ? "Public" : "Private"}{!canEdit ? " · View only" : " · Changes save to this project"}</p>
          {canEdit && <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => openAdd("upload")}><ImagePlus className="h-4 w-4" />Pictures & videos</Button>
            <Button variant="outline" className="rounded-full" onClick={() => openAdd("link")}><Link2 className="h-4 w-4" />Link</Button>
            <Button variant="outline" className="rounded-full" onClick={() => openAdd("note")}><StickyNote className="h-4 w-4" />Note</Button>
          </div>}
        </div>
        {items.isError ? <p role="alert">References couldn't load. <button className="underline" onClick={() => items.refetch()}>Try again</button></p> : items.isLoading ? <div className="h-64 animate-pulse rounded-3xl bg-muted" /> : view === "gallery" ? (
          <div className="rz-profile-panel min-h-64 rounded-3xl p-4 sm:p-5">
            {!items.data?.length ? <EmptyBoard /> : <div className="columns-1 gap-4 min-[450px]:columns-2 lg:columns-3">{items.data.map((item) => (
              <div key={item.id} className={`rz-smartboard-item mb-4 break-inside-avoid rounded-3xl ${item.id === selected ? "rz-liquid" : ""}`}>
                <ItemContent item={item} />
                {canEdit && item.user_id === user?.id && <button className="w-full min-h-11 rounded-b-3xl px-4 text-left text-xs text-muted-foreground" onClick={() => pick(item)}>Edit reference</button>}
              </div>
            ))}</div>}
          </div>
        ) : (
          <div className="rz-profile-panel relative overflow-hidden rounded-3xl">
            <TransformWrapper ref={transform} minScale={0.2} maxScale={2.5} initialScale={1} limitToBounds={false} wheel={{ step: 0.05 }} panning={{ excluded: ["rz-smartboard-item"], velocityDisabled: true }} doubleClick={{ disabled: true }} onTransform={(_, state) => setZoom(state.scale)}>
              <TransformComponent wrapperStyle={{ width: "100%", height: "min(65vh, 650px)", minHeight: "350px", touchAction: "none" }} contentStyle={{ width: BOARD_SIZE.width, height: BOARD_SIZE.height }}>
                <div className="rz-canvas relative" style={{ width: BOARD_SIZE.width, height: BOARD_SIZE.height }}>
                  {items.data?.map((item, index) => <CanvasItem key={item.id} item={item} index={index} selected={item.id === selected} editable={!!canEdit && item.user_id === user?.id} scale={zoom} onSelect={() => pick(item)} onSave={(patch) => change.mutate({ id: item.id, patch })} />)}
                  {!items.data?.length && <div className="w-[300px] p-6"><EmptyBoard /></div>}
                </div>
              </TransformComponent>
            </TransformWrapper>
            <PillToolbar className="absolute bottom-3" label="SmartBoard canvas tools">
              <PillTool icon={Plus} label="Zoom in" onClick={() => transform.current?.zoomIn(0.15, 0)} />
              <span className="px-2 text-xs">{Math.round(zoom * 100)}%</span>
              <PillTool icon={Minus} label="Zoom out" onClick={() => transform.current?.zoomOut(0.15, 0)} />
              <PillDivider /><PillTool icon={RotateCcw} label="Reset canvas view" onClick={() => transform.current?.resetTransform(0)} />
            </PillToolbar>
          </div>
        )}
        {view === "canvas" && <p className="text-xs text-muted-foreground">Scroll or pinch to zoom. Drag the background to pan.{canEdit && " Drag a card's grip to move it; select it to resize."}</p>}
        {canEdit && target && target.user_id === user?.id && <>
          <CanvasInspector targetId={target.id} label="Reference" title={target.title ?? ""} text={target.content_type === "note" || target.content_type === "link" ? target.content ?? target.link_url ?? "" : undefined} onChange={(patch) => setDraft((prev) => ({ title: patch.title ?? prev?.title ?? target.title ?? "", text: patch.text ?? prev?.text ?? target.content ?? target.link_url ?? "" }))} onClose={() => { setSelected(null); setDraft(null); }} />
          {draft && <div className="fixed bottom-36 right-5 z-[60] flex gap-2"><Button className="rounded-full" disabled={busy} onClick={() => {
            try { change.mutate({ id: target.id, patch: { title: draft.title, ...(target.content_type === "link" ? { link_url: inspirationUrl(draft.text) } : target.content_type === "note" ? { content: draft.text } : {}) } }); } catch (e) { failed(e); }
          }}>Save reference</Button></div>}
          <div className="flex items-center gap-2"><RemoveButton label="Remove reference" onRemove={() => remove.mutate(target.id)} /><span className="text-xs text-muted-foreground">Select remove twice to delete this reference.</span></div>
        </>}
      </>}
      <Dialog open={!!add} onOpenChange={(on) => { if (!on && !adding.isPending) setAdd(null); }}>
        <DialogContent><DialogHeader><DialogTitle>{add === "upload" ? "Add pictures & videos" : add === "link" ? "Add inspiration link" : "Add a note"}</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (canEdit && add) adding.mutate(); }}>
            <label className="block text-sm">Title <span className="text-muted-foreground">(optional)</span><input className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            {add === "upload" ? <label className="block text-sm">Picture or video<input aria-label="Picture or video" type="file" accept="image/*,video/*" className="mt-2 block max-w-full text-sm" onChange={(e) => setFile(e.target.files?.[0])} /><span className="mt-2 block text-xs text-muted-foreground">Up to 20MB. Your original file stays private.</span></label> : add === "link" ? <label className="block text-sm">Inspiration URL<input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" required className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3" value={text} onChange={(e) => setText(e.target.value)} placeholder="www.rhozeland.com or https://…" /></label> : <label className="block text-sm">Note<textarea required className="mt-2 w-full rounded-xl border border-border bg-background p-3" rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>}
            <Button type="submit" className="w-full rounded-full" disabled={adding.isPending || (add === "upload" && !file)}>{adding.isPending ? "Adding…" : "Add to SmartBoard"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EmptyBoard() { return <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center"><ImagePlus className="h-7 w-7 text-muted-foreground" /><p className="text-sm text-muted-foreground">Your next idea starts here.</p><p className="text-xs text-muted-foreground">Add a picture, video, link or note.</p></div>; }

function ItemContent({ item, fill = false }: { item: BoardItem; fill?: boolean }) {
  // Gallery cards size to the picture. Canvas cards have a fixed frame, so the media fills that frame.
  const mediaClass = fill ? "absolute inset-0 h-full w-full object-cover" : "max-h-96 w-full object-cover";
  return <div className={`overflow-hidden rounded-[inherit] ${fill ? "flex h-full flex-col" : ""}`}>
    {item.content_type === "image" && item.file_url && (
      fill ? <div className="relative min-h-0 flex-1"><img src={item.file_url} alt={item.title || "Inspiration picture"} className={mediaClass} loading="lazy" /></div>
        : <img src={item.file_url} alt={item.title || "Inspiration picture"} className={mediaClass} loading="lazy" />
    )}
    {item.content_type === "video" && item.file_url && (
      fill ? <div className="relative min-h-0 flex-1"><video src={item.file_url} controls playsInline preload="metadata" className={mediaClass} /></div>
        : <video src={item.file_url} controls playsInline preload="metadata" className={mediaClass} />
    )}
    <div className="space-y-2 p-4">
      {item.title && <h3 className="break-words text-sm font-medium">{item.title}</h3>}
      {item.content && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{item.content}</p>}
      {item.link_url && <a href={/^https?:\/\//i.test(item.link_url) ? item.link_url : undefined} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 break-all text-sm underline"><Link2 className="h-4 w-4 shrink-0" />{item.link_url}</a>}
    </div>
  </div>;
}

function CanvasItem({ item, index, selected, editable, scale, onSelect, onSave }: { item: BoardItem; index: number; selected: boolean; editable: boolean; scale: number; onSelect: () => void; onSave: (patch: Partial<BoardItem>) => void }) {
  const node = useRef<HTMLDivElement>(null);
  const rect = boardRect(item, index);
  const [local, setLocal] = useState(rect);
  useEffect(() => setLocal(boardRect(item, index)), [item.position_x, item.position_y, item.item_width, item.item_height, index]);
  const gesture = (e: React.PointerEvent, dir?: ResizeDir) => {
    if (!editable || !node.current) return;
    e.preventDefault(); e.stopPropagation(); onSelect();
    const start = local;
    const next = (dx: number, dy: number) => {
      const changed = dir ? resizeRect(dir, start, dx / scale, dy / scale, 160, 140) : { ...start, x: start.x + dx / scale, y: start.y + dy / scale };
      return boardRect({ position_x: changed.x, position_y: changed.y, item_width: changed.w, item_height: changed.h });
    };
    trackPointer(e, (dx, dy) => {
      const r = next(dx, dy); const el = node.current; if (!el) return;
      Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    }, (dx, dy) => { const r = next(dx, dy); setLocal(r); onSave({ position_x: r.x, position_y: r.y, item_width: r.w, item_height: r.h }); });
  };
  return <div ref={node} data-testid={`canvas-reference-${item.id}`} className="rz-smartboard-item absolute rounded-3xl" style={{ left: local.x, top: local.y, width: local.w, height: local.h, zIndex: selected ? 2 : 1 }} onClick={onSelect}>
    <div className={`flex h-full flex-col overflow-hidden rounded-3xl ${selected ? "rz-liquid" : ""}`}>
      {editable && <button type="button" aria-label={`Move ${item.title || "reference"}`} className="flex h-9 w-full cursor-grab items-center justify-center touch-none bg-muted/40" onPointerDown={(e) => gesture(e)}><Grip className="h-4 w-4" /></button>}
      {/* Canvas tiles keep a fixed frame, so the picture or clip fills that frame. */}
      <ItemContent item={item} fill />
    </div>
    {selected && editable && <SelectionFrame onResizeStart={(dir, e) => gesture(e, dir)} />}
  </div>;
}