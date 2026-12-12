/**
 * CanvasToolbar — floating black pill at the bottom-center of the release
 * canvas. Provides node creation, upload, and gallery pick.
 */
import { useRef, useState } from "react";
import { Plus, Upload, Images, Music4, StickyNote, Milestone, Image as ImageIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CanvasKind } from "@/hooks/useCanvasCards";
import { PillTool, PillToolbar } from "./PillToolbar";

interface Props {
  onAddNode: (kind: CanvasKind) => void;
  onUploadFiles: (files: File[]) => void;
  onOpenGallery: () => void;
}

type Item = "add" | "upload" | "gallery";

const CanvasToolbar = ({ onAddNode, onUploadFiles, onOpenGallery }: Props) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<Item>("add");
  return (
    <PillToolbar className="fixed bottom-20 md:bottom-6">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <PillTool icon={Plus} label="Add" text groupId="canvas-toolbar" active={active === "add"} onHover={() => setActive("add")} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" side="top" className="w-48">
          <DropdownMenuItem onClick={() => onAddNode("sticky")} className="gap-2">
            <StickyNote className="h-4 w-4 text-brand-mint" /> Note
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddNode("milestone")} className="gap-2">
            <Milestone className="h-4 w-4 text-brand-orange" /> Milestone
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddNode("moodboard")} className="gap-2">
            <ImageIcon className="h-4 w-4 text-brand-yellow" /> SmartBoard
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddNode("media")} className="gap-2">
            <Music4 className="h-4 w-4 text-brand-pink" /> Empty media
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PillTool
        icon={Upload} label="Upload" text groupId="canvas-toolbar"
        active={active === "upload"} onHover={() => setActive("upload")}
        onClick={() => fileRef.current?.click()}
      />
      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onUploadFiles(files);
          e.target.value = "";
        }}
      />

      <PillTool
        icon={Images} label="Gallery" text groupId="canvas-toolbar"
        active={active === "gallery"} onHover={() => setActive("gallery")}
        onClick={onOpenGallery}
      />
    </PillToolbar>
  );
};

export default CanvasToolbar;
