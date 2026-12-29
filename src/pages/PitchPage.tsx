/**
 * The Pitch tab. It opens in Flow Mode. Grid is a view of the same pitches, not another place.
 * A rhozeland.com handoff still lands on the claim screen.
 */
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { FlowViewToggle } from "@/components/pitch/FlowViewToggle";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import PitchFlowPage from "@/pages/PitchFlowPage";
import PitchRoomPage from "@/pages/PitchRoomPage";

const VIEW_KEY = "rhozeos.pitch-view";

const PitchPage = () => {
  const [params, setParams] = useSearchParams();
  const handoff = readRhozelandHandoff(params);
  const grid = params.get("view") === "grid";
  // First visit stays in Flow. A later visit can reopen the grid they last chose.
  useEffect(() => {
    if (handoff || params.get("view")) return;
    try {
      if (localStorage.getItem(VIEW_KEY) === "grid") {
        setParams((prev) => {
          const out = new URLSearchParams(prev);
          out.set("view", "grid");
          return out;
        }, { replace: true });
      }
    } catch { /* private browsing can block storage */ }
  }, [handoff, params, setParams]);
  const setView = (next: "flow" | "grid") => {
    try { localStorage.setItem(VIEW_KEY, next); } catch { /* ignore */ }
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "grid") out.set("view", "grid");
      else out.delete("view");
      return out;
    }, { replace: true });
  };

  if (handoff) return <PitchRoomPage />;
  if (grid) {
    return (
      <div className="rz-pitch-grid">
        {/* Clear the fixed nav before the view toggle and the project grid. */}
        <div className="mx-auto w-full max-w-[1280px] px-5 md:px-0">
          <FlowViewToggle view="grid" onChange={setView} />
        </div>
        <PitchRoomPage />
      </div>
    );
  }
  return <PitchFlowPage onGrid={() => setView("grid")} />;
};

export default PitchPage;
