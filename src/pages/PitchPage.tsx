/**
 * The Pitch tab. It opens in Flow Mode. Grid is a view of the same pitches, not another place.
 * A rhozeland.com handoff still lands on the claim screen.
 */
import { useSearchParams } from "react-router-dom";
import { FlowViewToggle } from "@/components/pitch/FlowViewToggle";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import PitchFlowPage from "@/pages/PitchFlowPage";
import PitchRoomPage from "@/pages/PitchRoomPage";

const PitchPage = () => {
  const [params, setParams] = useSearchParams();
  const handoff = readRhozelandHandoff(params);
  const grid = params.get("view") === "grid";
  const setView = (next: "flow" | "grid") => {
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
      <div>
        <FlowViewToggle view="grid" onChange={setView} />
        <PitchRoomPage />
      </div>
    );
  }
  return <PitchFlowPage onGrid={() => setView("grid")} />;
};

export default PitchPage;
