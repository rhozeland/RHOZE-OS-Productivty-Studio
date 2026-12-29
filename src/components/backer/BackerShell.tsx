/** Shared light desk canvas; each project keeps the same palette across pages. */
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import CoinGeckoCredit from "./CoinGeckoCredit";
import "@/styles/rz-app.css";

import { coverPalette } from "@/components/CoverCard";

export const projectPalette = coverPalette;

const BackerShell = ({ children, hasPrice = false, wide = false }: { children: ReactNode; hasPrice?: boolean; wide?: boolean }) => {
  const { projectId } = useParams();
  const palette = projectPalette(projectId || "rhozeland-backer");

  return (
    // The four-item dock already goes home, so this page starts on the project itself.
    <div className="rz-app backer-wash rz-desk -mx-4 -mt-4 min-h-[70vh] bg-[#F4F6F7] px-4 pb-40 pt-4 text-[#231F20] md:-mx-8 md:px-8 md:pb-10" data-palette={palette}>
      <div className={`rz-desk-content mx-auto max-w-lg ${wide ? "md:max-w-5xl" : "md:max-w-3xl"}`}>
        <div className="rz-desk-body">{children}</div>
        <footer className="rz-desk-footer mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-card/70 px-5 py-4 text-xs text-muted-foreground">
          <a href="https://rhozeland.com" className="transition-colors hover:text-foreground">Created with Rhozeland</a>
          {hasPrice && <CoinGeckoCredit />}
        </footer>
      </div>
    </div>
  );
};

export default BackerShell;
