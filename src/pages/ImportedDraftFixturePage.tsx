/**
 * Local stand-in for a private imported draft.
 * The real draft needs the owner's sign-in, so this page feeds DealRoom the same shape.
 */
import { Navigate } from "react-router-dom";
import { DealRoom } from "@/components/pitch/DealRoom";
import type { PitchMediaItem } from "@/lib/pitch-demos";
import type { PitchRow } from "@/lib/pitch-db";

const FIXTURE: PitchRow = {
  // A real UUID shape, so the draft page queries do not 400 on a made-up id.
  id: "77777777-7777-4777-8777-777777777777",
  creator_id: "00000000-0000-4000-8000-00000000d3a0",
  slug: "imported-draft-fixture",
  title: "Account move draft",
  summary: "This draft came over from rhozeland.com with the original project description. The film behind the title is bright in places, so the long description sits on the solid panel under the video instead of on the picture. The panel keeps every line readable on a phone and on a desktop, in light mode and in dark mode.",
  cover: "/projects/fus/season2/loop-episode-3-highlight.mp4",
  goal_cad: 0,
  deadline: "2027-06-01T23:59:59Z",
  rewards: [],
  tokenize_interest: false,
  status: "draft",
  is_demo: false,
  created_at: "",
  published_at: null,
  creator_name: null,
  story: "Imported story stays on the draft until the owner publishes.",
  imported_from: "rhozeland",
};

const MEDIA: PitchMediaItem[] = [
  // Bright freestyle footage, so a weak scrim would fail the same way the live draft did.
  { id: "imported-draft-hero", kind: "video", url: "/projects/fus/season2/loop-episode-3-highlight.mp4", caption: "Imported draft film", sort: 0, fit: "cover", hero: true },
];

const ImportedDraftFixturePage = () => {
  // The fixture is only for local checks. A public build should not show a fake draft.
  if (!import.meta.env.DEV) return <Navigate to="/pitch?view=grid" replace />;
  return <DealRoom pitch={FIXTURE} raised={0} canManage mediaOverride={MEDIA} onBack={() => undefined} />;
};

export default ImportedDraftFixturePage;
