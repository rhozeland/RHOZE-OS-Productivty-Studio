/**
 * ProjectBoardCanvas — a whiteboard for each project's Board tab.
 *
 * Features:
 *  - Pan (space-drag or middle-mouse / right-drag), zoom (+/− buttons + ctrl/⌘ wheel)
 *  - Drag, resize, rotate any item (deliverables + sticky notes + drawings)
 *  - Sticky notes (color picker, inline text)
 *  - Freehand pen (draws SVG path; persists as a 'drawing' element)
 *  - Background removal on images ("Cutout") using @imgly/background-removal
 *  - Shared across the whole project team
 *  - Read-only when the viewer can't manage the project
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  MousePointer2,
  Pencil,
  StickyNote,
  Image as ImageIcon,
  Scissors,
  Trash2,
  Plus,
  Minus,
  RotateCcw,
  Loader2,
  X,
  Hand,
  Type,
  Bold,
  Italic,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";
import SelectionFrame from "@/components/canvas/SelectionFrame";
import CanvasInspector, { type InspectorPatch } from "@/components/canvas/CanvasInspector";
import { PillDivider, PillTool, PillToolbar } from "@/components/canvas/PillToolbar";
import { dragRadius, resizeRect, type ResizeDir } from "@/lib/canvas-geometry";
import { spring } from "@/lib/motion";

const TEXT_COLORS = ["#0F172A", "#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#F24CAE", "#FFFFFF"];
const TEXT_FONTS = [
  { label: "Sans", value: "'Inter', system-ui, sans-serif" },
  { label: "Serif", value: "'Playfair Display', Georgia, serif" },
  { label: "Display", value: "'Space Grotesk', system-ui, sans-serif" },
  { label: "Handwritten", value: "'Caveat', 'Comic Sans MS', cursive" },
];
const TEXT_SIZES = [14, 18, 24, 32, 48, 72];

interface Deliverable {
  id: string;
  title: string | null;
  file_url: string | null;
  file_name: string | null;
  mime_type: string | null;
  board_x: number | null;
  board_y: number | null;
  board_width: number | null;
  board_height: number | null;
  board_rotation: number | null;
  board_z: number | null;
  bg_removed: boolean | null;
}

interface BoardElement {
  id: string;
  kind: "note" | "drawing" | "shape";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z: number;
  color: string | null;
  payload: any;
}

type Tool = "select" | "pan" | "pen" | "note" | "text";

interface Props {
  projectId: string;
  canManage: boolean;
  onAdd: () => void;
}

const NOTE_COLORS = ["#FEF3C7", "#FCE7F3", "#DBEAFE", "#DCFCE7", "#FED7AA", "#E9D5FF"];
const PEN_COLORS = ["#1F2937", "#EF4444", "#3B82F6", "#10B981", "#F59E0B", "#F24CAE"];

const ProjectBoardCanvas = ({ projectId, canManage, onAdd }: Props) => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const wrapRef = useRef<HTMLDivElement>(null);

  const [tool, setTool] = useState<Tool>("select");
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [spaceDown, setSpaceDown] = useState(false);
  const [noteColor, setNoteColor] = useState(NOTE_COLORS[0]);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [penWidth, setPenWidth] = useState(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cuttingId, setCuttingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Files have no corner-radius column, so their radius lasts for this visit only.
  const [fileRadii, setFileRadii] = useState<Record<string, number>>({});
  const liveSaves = useRef(new Map<string, { table: "project_deliverables" | "project_board_elements"; patch: Record<string, any>; timer: number }>());
  useEffect(() => {
    if (!expanded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [expanded]);

  // ───── data ─────
  const { data: deliverables } = useQuery({
    queryKey: ["project-deliverables", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_deliverables")
        .select("id,title,file_url,file_name,mime_type,board_x,board_y,board_width,board_height,board_rotation,board_z,bg_removed")
        .eq("project_id", projectId);
      if (error) throw error;
      return (data as any[]).filter((d) => d.file_url) as Deliverable[];
    },
  });

  const { data: elements } = useQuery({
    queryKey: ["project-board-elements", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_board_elements" as any)
        .select("*")
        .eq("project_id", projectId);
      if (error) throw error;
      return (data as any[]) as BoardElement[];
    },
  });

  // realtime sync
  useEffect(() => {
    const ch = supabase
      .channel(`board-${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "project_board_elements", filter: `project_id=eq.${projectId}` }, () => {
        qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "project_deliverables", filter: `project_id=eq.${projectId}` }, () => {
        qc.invalidateQueries({ queryKey: ["project-deliverables", projectId] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [projectId, qc]);

  // ───── derived: place legacy (positionless) deliverables in a starter grid ─────
  const positioned = useMemo(() => {
    if (!deliverables) return [] as Deliverable[];
    return deliverables.map((d, i) => {
      if (d.board_x != null && d.board_y != null) return d;
      const col = i % 4;
      const row = Math.floor(i / 4);
      return {
        ...d,
        board_x: 40 + col * 260,
        board_y: 40 + row * 240,
        board_width: d.board_width ?? 240,
        board_height: d.board_height ?? 200,
        board_rotation: d.board_rotation ?? 0,
        board_z: d.board_z ?? 0,
      };
    });
  }, [deliverables]);

  // ───── keyboard ─────
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !["INPUT","TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setSpaceDown(true);
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId && canManage && !["INPUT","TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
          deleteSelected();
        }
      }
      if (e.key === "Escape") {
        setSelectedId(null);
        setTool("select");
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, canManage]);

  // ───── mutations ─────
  const patchDeliverable = async (id: string, patch: Partial<Deliverable>) => {
    await supabase.from("project_deliverables").update(patch as any).eq("id", id);
  };
  const patchElement = async (id: string, patch: Partial<BoardElement>) => {
    await supabase.from("project_board_elements" as any).update(patch as any).eq("id", id);
  };
  const deleteDeliverable = async (id: string) => {
    const { error } = await supabase.from("project_deliverables").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["project-deliverables", projectId] });
  };
  const deleteElement = async (id: string) => {
    const { error } = await supabase.from("project_board_elements" as any).delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const isElement = elements?.some((e) => e.id === selectedId);
    if (isElement) deleteElement(selectedId);
    else deleteDeliverable(selectedId);
    setSelectedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, elements]);

  const addElement = async (el: Omit<BoardElement, "id" | "z">) => {
    if (!user) return;
    const { error } = await supabase.from("project_board_elements" as any).insert({
      project_id: projectId,
      created_by: user.id,
      kind: el.kind,
      x: Math.round(el.x),
      y: Math.round(el.y),
      width: Math.round(el.width),
      height: Math.round(el.height),
      rotation: el.rotation,
      color: el.color,
      payload: el.payload,
    });
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
  };

  // ───── pan / zoom ─────
  const screenToWorld = (sx: number, sy: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { x: (sx - rect.left - pan.x) / zoom, y: (sy - rect.top - pan.y) / zoom };
  };

  const onCanvasMouseDown = (e: React.MouseEvent) => {
    const isPan = tool === "pan" || spaceDown || e.button === 1 || e.button === 2;
    if (isPan) {
      e.preventDefault();
      const startX = e.clientX, startY = e.clientY;
      const start = { ...pan };
      const move = (ev: MouseEvent) => setPan({ x: start.x + (ev.clientX - startX), y: start.y + (ev.clientY - startY) });
      const up = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); };
      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
      return;
    }
    if (tool === "note" && canManage) {
      const wp = screenToWorld(e.clientX, e.clientY);
      addElement({ kind: "note", x: wp.x - 110, y: wp.y - 90, width: 220, height: 180, rotation: 0, color: noteColor, payload: { text: "" } });
      setTool("select");
      return;
    }
    if (tool === "text" && canManage) {
      const wp = screenToWorld(e.clientX, e.clientY);
      addElement({
        kind: "shape",
        x: wp.x - 120,
        y: wp.y - 24,
        width: 240,
        height: 56,
        rotation: 0,
        color: TEXT_COLORS[0],
        payload: {
          type: "text",
          text: "",
          fontSize: 24,
          fontFamily: TEXT_FONTS[0].value,
          bold: false,
          italic: false,
          align: "left",
        },
      });
      setTool("select");
      return;
    }
    if (tool === "pen" && canManage) {
      // pen handled in onPenDown
      return;
    }
    // background click: deselect
    if ((e.target as HTMLElement).dataset?.canvasbg) setSelectedId(null);
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.002;
    setZoom((z) => Math.max(0.25, Math.min(3, z * (1 + delta))));
  };

  // ───── pen tool (ref + rAF based to avoid lag) ─────
  const drawingRef = useRef<{ pts: { x: number; y: number }[]; color: string; w: number } | null>(null);
  const livePolylineRef = useRef<SVGPolylineElement>(null);
  const [drawingVersion, setDrawingVersion] = useState(0); // only used to mount/unmount the overlay svg

  const onPenDown = (e: React.MouseEvent) => {
    if (tool !== "pen" || !canManage) return;
    e.preventDefault();
    const wp = screenToWorld(e.clientX, e.clientY);
    drawingRef.current = { pts: [wp], color: penColor, w: penWidth };
    setDrawingVersion((v) => v + 1);

    let raf = 0;
    let pending: { x: number; y: number } | null = null;
    const flush = () => {
      raf = 0;
      const d = drawingRef.current;
      const node = livePolylineRef.current;
      if (!d || !node || !pending) return;
      // Only push the point if it moved meaningfully (skip sub-pixel duplicates)
      const last = d.pts[d.pts.length - 1];
      if (!last || Math.hypot(pending.x - last.x, pending.y - last.y) > 0.75) {
        d.pts.push(pending);
        node.setAttribute("points", d.pts.map((p) => `${p.x},${p.y}`).join(" "));
      }
      pending = null;
    };

    const move = (ev: MouseEvent) => {
      pending = screenToWorld(ev.clientX, ev.clientY);
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const up = async () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      if (raf) cancelAnimationFrame(raf);
      const d = drawingRef.current;
      drawingRef.current = null;
      setDrawingVersion((v) => v + 1);
      if (!d || d.pts.length < 2) return;
      const xs = d.pts.map((p) => p.x); const ys = d.pts.map((p) => p.y);
      const minX = Math.min(...xs), minY = Math.min(...ys);
      const maxX = Math.max(...xs), maxY = Math.max(...ys);
      const pad = d.w + 4;
      const w = maxX - minX + pad * 2;
      const h = maxY - minY + pad * 2;
      const rel = d.pts.map((p) => ({ x: p.x - minX + pad, y: p.y - minY + pad }));
      addElement({
        kind: "drawing",
        x: minX - pad,
        y: minY - pad,
        width: Math.max(20, w),
        height: Math.max(20, h),
        rotation: 0,
        color: d.color,
        payload: { points: rel, strokeWidth: d.w },
      });
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  };

  // ───── drag/resize handler factory ─────
  const beginDrag = (e: React.MouseEvent, id: string, x: number, y: number, persist: (patch: any) => void) => {
    if (!canManage || tool === "pen") return;
    e.stopPropagation();
    setSelectedId(id);
    if (tool !== "select") return;
    const startX = e.clientX, startY = e.clientY;
    let curX = x, curY = y;
    const move = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      curX = x + dx; curY = y + dy;
      const node = document.getElementById(`item-${id}`);
      if (node) node.style.transform = `translate3d(${curX}px, ${curY}px, 0) rotate(var(--rot, 0deg))`;
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      if (dragNode) dragNode.style.willChange = "";
      if (curX !== x || curY !== y) persist({ x: Math.round(curX), y: Math.round(curY) });
    };
    const dragNode = document.getElementById(`item-${id}`);
    if (dragNode) dragNode.style.willChange = "transform";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  };

  // Resize from any handle. The node follows the pointer directly; the new
  // box is saved once, on release.
  const beginResize = (
    dir: ResizeDir, e: React.PointerEvent, id: string,
    box: { x: number; y: number; w: number; h: number }, persist: (patch: any) => void,
  ) => {
    if (!canManage) return;
    const startX = e.clientX, startY = e.clientY;
    let cur = box;
    const node = document.getElementById(`item-${id}`);
    const move = (ev: PointerEvent) => {
      cur = resizeRect(dir, box, (ev.clientX - startX) / zoom, (ev.clientY - startY) / zoom);
      if (node) {
        node.style.width = `${cur.w}px`; node.style.height = `${cur.h}px`;
        node.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0) rotate(var(--rot, 0deg))`;
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      persist({ x: Math.round(cur.x), y: Math.round(cur.y), width: Math.round(cur.w), height: Math.round(cur.h) });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Corner radius from the orange diamond; `commit` receives the final value.
  const beginRadius = (e: React.PointerEvent, id: string, start: number, w: number, h: number, commit: (r: number) => void) => {
    const startX = e.clientX, startY = e.clientY;
    const inner = document.getElementById(`item-${id}`)?.querySelector<HTMLElement>("[data-card-body]");
    const at = (ev: PointerEvent) => dragRadius(start, (ev.clientX - startX) / zoom, (ev.clientY - startY) / zoom, w, h);
    const move = (ev: PointerEvent) => { if (inner) inner.style.borderRadius = `${at(ev)}px`; };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      commit(at(ev));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  // Files keep their board position in board_* columns.
  const persistFile = (id: string) => (p: { x?: number; y?: number; width?: number; height?: number }) => {
    const patch: Partial<Deliverable> = {};
    if (p.x !== undefined) patch.board_x = p.x;
    if (p.y !== undefined) patch.board_y = p.y;
    if (p.width !== undefined) patch.board_width = p.width;
    if (p.height !== undefined) patch.board_height = p.height;
    qc.setQueryData(["project-deliverables", projectId], (prev: Deliverable[] | undefined) =>
      prev?.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    patchDeliverable(id, patch);
  };
  const persistElement = (id: string) => (p: Partial<BoardElement>) => {
    qc.setQueryData(["project-board-elements", projectId], (prev: BoardElement[] | undefined) =>
      prev?.map((el) => (el.id === id ? { ...el, ...p } : el)));
    patchElement(id, p);
  };

  // Inspector edits: the card updates on every keystroke, the save is debounced.
  const liveEdit = (table: "project_deliverables" | "project_board_elements", id: string, patch: Record<string, any>) => {
    const key = table === "project_deliverables" ? "project-deliverables" : "project-board-elements";
    qc.setQueryData([key, projectId], (prev: any[] | undefined) => prev?.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    const waiting = liveSaves.current.get(id);
    if (waiting) window.clearTimeout(waiting.timer);
    const merged = { ...(waiting?.patch ?? {}), ...patch };
    const timer = window.setTimeout(() => {
      liveSaves.current.delete(id);
      supabase.from(table as any).update(merged as any).eq("id", id).then(({ error }) => {
        if (error) toast.error("That change couldn’t be saved. Please try again.");
      });
    }, 400);
    liveSaves.current.set(id, { table, patch: merged, timer });
  };

  const selectedFile = canManage ? positioned.find((d) => d.id === selectedId) : undefined;
  const selectedElement = canManage ? elements?.find((el) => el.id === selectedId) : undefined;
  const elementHasText = !!selectedElement && (selectedElement.kind === "note" || selectedElement.payload?.type === "text");
  const onInspect = (patch: InspectorPatch) => {
    if (selectedFile && patch.title !== undefined) liveEdit("project_deliverables", selectedFile.id, { title: patch.title });
    if (selectedElement) {
      const next: Record<string, any> = {};
      if (patch.text !== undefined) next.payload = { ...selectedElement.payload, text: patch.text };
      if (patch.color !== undefined) next.color = patch.color;
      if (Object.keys(next).length) liveEdit("project_board_elements", selectedElement.id, next);
    }
  };

  const cutoutImage = async (d: Deliverable) => {
    if (!d.file_url || !user) return;
    setCuttingId(d.id);
    try {
      const { removeBackground } = await import("@imgly/background-removal");
      toast.loading("Removing background…", { id: `cut-${d.id}` });
      const blob = await removeBackground(d.file_url);
      const file = new File([blob], `cutout-${Date.now()}.png`, { type: "image/png" });
      const path = `${user.id}/deliverables/${projectId}/cutout_${Date.now()}.png`;
      const { error: upErr } = await supabase.storage.from("flow-uploads").upload(path, file, { contentType: "image/png" });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("flow-uploads").getPublicUrl(path);
      await supabase.from("project_deliverables").update({
        file_url: pub.publicUrl,
        mime_type: "image/png",
        bg_removed: true,
        content_hash: null,
      } as any).eq("id", d.id);
      qc.invalidateQueries({ queryKey: ["project-deliverables", projectId] });
      toast.success("Background removed", { id: `cut-${d.id}` });
    } catch (e: any) {
      toast.error("Couldn't remove background", { id: `cut-${d.id}`, description: e?.message });
    } finally {
      setCuttingId(null);
    }
  };

  // ───── render helpers ─────
  const renderDeliverable = (d: Deliverable) => {
    const mime = d.mime_type ?? "";
    const isImage = mime.startsWith("image/");
    const isVideo = mime.startsWith("video/");
    const isAudio = mime.startsWith("audio/");
    const isLink = mime === "text/uri-list" || (!mime && d.file_url?.startsWith("http"));
    const selected = selectedId === d.id;
    const isCutting = cuttingId === d.id;

    return (
      <div
        id={`item-${d.id}`}
        key={d.id}
        className="absolute select-none group"
        style={{
          ["--rot" as any]: `${d.board_rotation ?? 0}deg`,
          transform: `translate3d(${d.board_x}px, ${d.board_y}px, 0) rotate(${d.board_rotation ?? 0}deg)`,
          width: d.board_width ?? 240,
          height: d.board_height ?? 200,
          zIndex: d.board_z ?? 0,
          cursor: canManage && tool === "select" ? "grab" : "default",
        }}
        onMouseDown={(e) => beginDrag(e, d.id, d.board_x!, d.board_y!, persistFile(d.id))}
        onDragStart={(e) => e.preventDefault()}
        draggable={false}
        onClick={(e) => { e.stopPropagation(); setSelectedId(d.id); }}
      >
        <div
          data-card-body
          className={`relative h-full w-full ${d.bg_removed ? "" : `overflow-hidden rounded-xl border border-border shadow-md ${selected ? "rz-liquid" : "bg-card"}`}`}
          style={fileRadii[d.id] != null ? { borderRadius: fileRadii[d.id] } : undefined}
        >
        {isImage && (
          <img src={d.file_url!} alt={d.title ?? ""} className="w-full h-full object-cover pointer-events-none" draggable={false} />
        )}
        {isVideo && (
          <video src={d.file_url!} className="w-full h-full object-cover pointer-events-none" muted playsInline />
        )}
        {isAudio && (
          <div className="w-full h-full p-3 flex flex-col justify-center">
            <div className="text-xs font-medium truncate mb-2">{d.title}</div>
            <audio src={d.file_url!} controls className="w-full" onMouseDown={(e) => e.stopPropagation()} />
          </div>
        )}
        {isLink && !isImage && !isVideo && !isAudio && (
          <div className="w-full h-full p-3 flex flex-col justify-center pointer-events-none">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Link</div>
            <div className="text-sm font-medium truncate mt-1">{d.title}</div>
            <div className="text-[11px] text-muted-foreground truncate mt-1">{d.file_url}</div>
            {selected && (
              <a
                href={d.file_url!}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="pointer-events-auto mt-2 text-[11px] underline text-primary self-start"
              >
                Open link ↗
              </a>
            )}
          </div>
        )}
        {!isImage && !isVideo && !isAudio && !isLink && (
          <div className="w-full h-full p-3 flex flex-col justify-center">
            <div className="text-xs font-medium truncate">{d.title || d.file_name}</div>
          </div>
        )}

        </div>

        {/* selection toolbar */}
        {selected && canManage && (
          <div className="absolute -top-12 left-0 flex items-center gap-1 bg-background border border-border rounded-lg shadow-lg px-1 py-1 z-30">
            {isImage && (
              <button
                title="Remove background"
                onClick={(e) => { e.stopPropagation(); cutoutImage(d); }}
                disabled={isCutting}
                className="h-7 w-7 grid place-items-center rounded hover:bg-muted disabled:opacity-50"
              >
                {isCutting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scissors className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              title="Delete"
              onClick={(e) => { e.stopPropagation(); deleteDeliverable(d.id); setSelectedId(null); }}
              className="h-7 w-7 grid place-items-center rounded hover:bg-destructive hover:text-destructive-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {selected && (
          <SelectionFrame
            onResizeStart={canManage ? (dir, e) => beginResize(dir, e, d.id, { x: d.board_x!, y: d.board_y!, w: d.board_width ?? 240, h: d.board_height ?? 200 }, persistFile(d.id)) : undefined}
            onRadiusStart={canManage && !d.bg_removed ? (e) => beginRadius(e, d.id, fileRadii[d.id] ?? 12, d.board_width ?? 240, d.board_height ?? 200, (r) => setFileRadii((prev) => ({ ...prev, [d.id]: r }))) : undefined}
          />
        )}
      </div>
    );
  };

  const renderElement = (el: BoardElement) => {
    const selected = selectedId === el.id;
    return (
      <div
        id={`item-${el.id}`}
        key={el.id}
        className="absolute select-none"
        style={{
          ["--rot" as any]: `${el.rotation}deg`,
          transform: `translate3d(${el.x}px, ${el.y}px, 0) rotate(${el.rotation}deg)`,
          width: el.width,
          height: el.height,
          zIndex: el.z,
          cursor: canManage && tool === "select" ? "grab" : "default",
        }}
        onMouseDown={(e) => beginDrag(e, el.id, el.x, el.y, persistElement(el.id))}
        onClick={(e) => { e.stopPropagation(); setSelectedId(el.id); }}
      >
        <div
          data-card-body
          className={`relative h-full w-full ${selected && el.kind === "note" ? "rz-liquid" : ""}`}
          style={el.payload?.radius != null ? { borderRadius: el.payload.radius, overflow: "hidden" } : el.kind === "note" ? { borderRadius: 6 } : undefined}
        >
        {el.kind === "note" && (
          <NoteBody
            color={el.color ?? "#FEF3C7"}
            text={el.payload?.text ?? ""}
            editable={canManage}
            onChange={(text) => patchElement(el.id, { payload: { ...el.payload, text } } as any)}
          />
        )}
        {el.kind === "drawing" && (
          <svg className="w-full h-full overflow-visible pointer-events-none" viewBox={`0 0 ${el.width} ${el.height}`} preserveAspectRatio="none">
            <polyline
              points={(el.payload?.points ?? []).map((p: any) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={el.color ?? "#1F2937"}
              strokeWidth={el.payload?.strokeWidth ?? 3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {el.kind === "shape" && el.payload?.type === "text" && (
          <TextBody
            text={el.payload?.text ?? ""}
            color={el.color ?? TEXT_COLORS[0]}
            fontSize={el.payload?.fontSize ?? 24}
            fontFamily={el.payload?.fontFamily ?? TEXT_FONTS[0].value}
            bold={!!el.payload?.bold}
            italic={!!el.payload?.italic}
            align={el.payload?.align ?? "left"}
            editable={canManage}
            onChange={(text) => patchElement(el.id, { payload: { ...el.payload, text } } as any)}
          />
        )}

        </div>

        {selected && !canManage && <SelectionFrame />}
        {selected && canManage && (
          <>
            <div className="absolute -top-12 left-0 flex items-center gap-1 bg-background border border-border rounded-lg shadow-lg px-1.5 py-1 z-30 whitespace-nowrap">
              {el.kind === "note" && (
                <div className="flex items-center gap-1 pr-1.5 border-r border-border">
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c}
                      title="Change color"
                      onClick={(e) => {
                        e.stopPropagation();
                        patchElement(el.id, { color: c } as any);
                        qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className={`h-5 w-5 rounded-full border-2 ${el.color === c ? "border-foreground" : "border-transparent"}`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              )}

              {el.kind === "shape" && el.payload?.type === "text" && (
                <div className="flex items-center gap-1 pr-1.5 border-r border-border">
                  <select
                    title="Font"
                    value={el.payload?.fontFamily ?? TEXT_FONTS[0].value}
                    onChange={(e) => {
                      patchElement(el.id, { payload: { ...el.payload, fontFamily: e.target.value } } as any);
                      qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="h-7 text-xs bg-transparent border border-border rounded px-1.5"
                  >
                    {TEXT_FONTS.map((f) => (
                      <option key={f.value} value={f.value}>{f.label}</option>
                    ))}
                  </select>
                  <select
                    title="Size"
                    value={el.payload?.fontSize ?? 24}
                    onChange={(e) => {
                      patchElement(el.id, { payload: { ...el.payload, fontSize: Number(e.target.value) } } as any);
                      qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="h-7 text-xs bg-transparent border border-border rounded px-1.5 tabular-nums"
                  >
                    {TEXT_SIZES.map((s) => (
                      <option key={s} value={s}>{s}px</option>
                    ))}
                  </select>
                  <button
                    title="Bold"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      patchElement(el.id, { payload: { ...el.payload, bold: !el.payload?.bold } } as any);
                      qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                    }}
                    className={`h-7 w-7 grid place-items-center rounded ${el.payload?.bold ? "bg-foreground text-background" : "hover:bg-muted"}`}
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </button>
                  <button
                    title="Italic"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      patchElement(el.id, { payload: { ...el.payload, italic: !el.payload?.italic } } as any);
                      qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                    }}
                    className={`h-7 w-7 grid place-items-center rounded ${el.payload?.italic ? "bg-foreground text-background" : "hover:bg-muted"}`}
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex items-center gap-1 pl-1.5 border-l border-border">
                    {TEXT_COLORS.map((c) => (
                      <button
                        key={c}
                        title="Text color"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          patchElement(el.id, { color: c } as any);
                          qc.invalidateQueries({ queryKey: ["project-board-elements", projectId] });
                        }}
                        className={`h-5 w-5 rounded-full border ${el.color === c ? "border-foreground ring-2 ring-foreground/20" : "border-border"}`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <button
                title="Delete"
                onClick={(e) => { e.stopPropagation(); deleteElement(el.id); setSelectedId(null); }}
                onMouseDown={(e) => e.stopPropagation()}
                className="h-7 w-7 grid place-items-center rounded hover:bg-destructive hover:text-destructive-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <SelectionFrame
              onResizeStart={(dir, e) => beginResize(dir, e, el.id, { x: el.x, y: el.y, w: el.width, h: el.height }, persistElement(el.id))}
              onRadiusStart={el.kind === "drawing" ? undefined : (e) => beginRadius(e, el.id, el.payload?.radius ?? 6, el.width, el.height, (r) => persistElement(el.id)({ payload: { ...el.payload, radius: r } }))}
            />
          </>
        )}
      </div>
    );
  };

  // ───── render ─────
  const cursor =
    tool === "pan" || spaceDown ? "grab" :
    tool === "pen" ? "crosshair" :
    tool === "note" || tool === "text" ? "copy" : "default";


  return (
    <div
      ref={wrapRef}
      className={
        expanded
          ? "rz-canvas !fixed inset-0 z-[100] w-screen h-screen border-0 rounded-none"
          : "rz-canvas w-full rounded-3xl border border-border"
      }
      style={expanded ? { cursor } : { height: "min(78vh, 820px)", cursor }}
      onMouseDown={(e) => { onCanvasMouseDown(e); onPenDown(e); }}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={onWheel}
    >
      <div className="rz-canvas-glow" aria-hidden />
      {/* world */}
      <div
        data-canvasbg="true"
        className="absolute inset-0 origin-top-left"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        onMouseDown={(e) => { if ((e.target as HTMLElement).dataset.canvasbg) setSelectedId(null); }}
      >
        {positioned.map(renderDeliverable)}
        {(elements ?? []).map(renderElement)}

        {drawingRef.current && (
          <svg key={drawingVersion} className="absolute inset-0 overflow-visible pointer-events-none" style={{ width: 1, height: 1 }}>
            <polyline
              ref={livePolylineRef}
              points={drawingRef.current.pts.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={drawingRef.current.color}
              strokeWidth={drawingRef.current.w}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>

      {/* toolbar: one black pill; the white pill slides to the active tool */}
      {canManage && (
        <PillToolbar className="absolute bottom-4" label="Board tools">
          <PillTool icon={MousePointer2} label="Select" groupId="board-tool" active={tool === "select"} onClick={() => setTool("select")} />
          <PillTool icon={Hand} label="Pan" groupId="board-tool" active={tool === "pan"} onClick={() => setTool("pan")} />
          <PillTool icon={Pencil} label="Pen" groupId="board-tool" active={tool === "pen"} onClick={() => setTool("pen")} />
          <AnimatePresence initial={false}>
            {tool === "pen" && (
              <motion.div key="pen-options" layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={spring} className="flex shrink-0 items-center gap-1 px-1.5">
                {PEN_COLORS.map((c) => (
                  <button key={c} aria-label={`Pen color ${c}`} onClick={() => setPenColor(c)} className={`h-5 w-5 rounded-full border-2 ${penColor === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
                ))}
                <span className="mx-1 h-5 w-px bg-white/25" />
                {[2, 4, 8].map((w) => (
                  <button key={w} aria-label={`Pen width ${w}`} onClick={() => setPenWidth(w)} className={`h-5 w-5 grid place-items-center rounded-full ${penWidth === w ? "bg-white/25" : ""}`}>
                    <span className="rounded-full bg-white" style={{ width: w, height: w }} />
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <PillTool icon={StickyNote} label="Sticky note" groupId="board-tool" active={tool === "note"} onClick={() => setTool("note")} />
          <AnimatePresence initial={false}>
            {tool === "note" && (
              <motion.div key="note-options" layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={spring} className="flex shrink-0 items-center gap-1 px-1.5">
                {NOTE_COLORS.map((c) => (
                  <button key={c} aria-label={`Note color ${c}`} onClick={() => setNoteColor(c)} className={`h-5 w-5 rounded-full border-2 ${noteColor === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <PillTool icon={Type} label="Text" groupId="board-tool" active={tool === "text"} onClick={() => setTool("text")} />
          <PillTool icon={ImageIcon} label="Add file" onClick={onAdd} />
          <PillDivider />
          <PillTool icon={Minus} label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, z - 0.1))} />
          <motion.span layout className="w-10 shrink-0 text-center text-[11px] tabular-nums text-white/70">{Math.round(zoom * 100)}%</motion.span>
          <PillTool icon={Plus} label="Zoom in" onClick={() => setZoom((z) => Math.min(3, z + 0.1))} />
          <PillTool icon={RotateCcw} label="Reset view" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} />
          <PillTool icon={expanded ? Minimize2 : Maximize2} label={expanded ? "Exit fullscreen" : "Expand"} onClick={() => setExpanded((v) => !v)} />
        </PillToolbar>
      )}

      <CanvasInspector
        targetId={selectedFile?.id ?? selectedElement?.id ?? null}
        label={selectedFile ? "File" : selectedElement?.kind === "note" ? "Note" : selectedElement?.kind === "drawing" ? "Drawing" : "Text"}
        title={selectedFile ? selectedFile.title ?? "" : undefined}
        text={elementHasText ? selectedElement!.payload?.text ?? "" : undefined}
        color={selectedElement ? selectedElement.color ?? "" : undefined}
        colors={selectedElement?.kind === "note" ? NOTE_COLORS : selectedElement?.kind === "drawing" ? PEN_COLORS : TEXT_COLORS}
        onChange={onInspect}
        onClose={() => setSelectedId(null)}
        className="absolute bottom-20 right-3 top-14"
      />

      {/* empty state */}
      {positioned.length === 0 && (elements?.length ?? 0) === 0 && (
        <div className="absolute inset-0 grid place-items-center pointer-events-none">
          <div className="text-center pointer-events-auto">
            <div className="mx-auto h-14 w-14 rounded-full border-2 border-dashed border-border grid place-items-center mb-3">
              <ImageIcon className="h-6 w-6 text-muted-foreground/60" />
            </div>
            <p className="text-base font-medium">A blank whiteboard, all yours</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">Add a file, drop a sticky note, or scribble an idea. Drag to move, corner-handle to resize.</p>
            {canManage && (
              <Button size="sm" variant="outline" className="mt-3" onClick={onAdd}><Plus className="h-3.5 w-3.5 mr-1" /> Add file</Button>
            )}
          </div>
        </div>
      )}

      {/* expand toggle (always visible) */}
      <button
        onClick={() => setExpanded((v) => !v)}
        title={expanded ? "Exit fullscreen" : "Expand board"}
        className="absolute top-3 right-3 h-9 w-9 grid place-items-center rounded-full bg-background/95 backdrop-blur border border-border shadow-md hover:bg-muted z-40"
      >
        {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>

      {/* hint */}
      <div className="absolute top-3 right-14 text-[10px] text-muted-foreground bg-background/80 backdrop-blur px-2 py-1 rounded-md border border-border hidden md:block">
        Hold Space to pan · ⌘/Ctrl + scroll to zoom
      </div>
    </div>
  );
};

const NoteBody = ({ color, text, editable, onChange }: { color: string; text: string; editable: boolean; onChange: (t: string) => void }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  useEffect(() => { setDraft(text); }, [text]);
  return (
    <div
      className="w-full h-full p-3 shadow-md rounded-md"
      style={{ background: color }}
      onDoubleClick={(e) => { e.stopPropagation(); if (editable) setEditing(true); }}
    >
      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { setEditing(false); if (draft !== text) onChange(draft); }}
          onMouseDown={(e) => e.stopPropagation()}
          className="w-full h-full bg-transparent outline-none resize-none text-sm text-foreground"
          placeholder="Type a note…"
        />
      ) : (
        <div className="w-full h-full whitespace-pre-wrap break-words text-sm text-foreground/90 overflow-hidden">
          {text || <span className="text-foreground/40">Double-click to edit</span>}
        </div>
      )}
    </div>
  );
};

const TextBody = ({
  text, color, fontSize, fontFamily, bold, italic, align, editable, onChange,
}: {
  text: string;
  color: string;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
  editable: boolean;
  onChange: (t: string) => void;
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  useEffect(() => { setDraft(text); }, [text]);
  const style: React.CSSProperties = {
    color,
    fontSize,
    fontFamily,
    fontWeight: bold ? 500 : 300,
    fontStyle: italic ? "italic" : "normal",
    textAlign: align,
    lineHeight: 1.15,
  };
  return (
    <div
      className="w-full h-full p-2"
      onDoubleClick={(e) => { e.stopPropagation(); if (editable) setEditing(true); }}
    >
      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { setEditing(false); if (draft !== text) onChange(draft); }}
          onMouseDown={(e) => e.stopPropagation()}
          className="w-full h-full bg-transparent outline-none resize-none"
          style={style}
          placeholder="Type…"
        />
      ) : (
        <div className="w-full h-full whitespace-pre-wrap break-words overflow-hidden" style={style}>
          {text || <span style={{ ...style, opacity: 0.35 }}>Double-click to edit</span>}
        </div>
      )}
    </div>
  );
};

export default ProjectBoardCanvas;

