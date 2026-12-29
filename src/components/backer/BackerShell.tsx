/** Shared light desk canvas; each project keeps the same palette across pages. */
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import rhozelandMark from "@/assets/logo.png";
import CoinGeckoCredit from "./CoinGeckoCredit";

import { coverPalette } from "@/components/CoverCard";
import { PRODUCT_NAME } from "@/lib/product-name";

export const projectPalette = coverPalette;

const BackerShell = ({ children, hasPrice = false, wide = false }: { children: ReactNode; hasPrice?: boolean; wide?: boolean }) => {
  const { projectId } = useParams();
  const palette = projectPalette(projectId || "rhozeland-backer");

  return (
    <div className="backer-wash rz-desk -mx-4 -mt-4 min-h-[70vh] px-4 pb-28 pt-6 text-foreground md:-mx-8 md:px-8 md:pb-10" data-palette={palette}>
      <div className={`rz-desk-content mx-auto max-w-lg ${wide ? "md:max-w-5xl" : "md:max-w-3xl"}`}>
        <nav aria-label={`${PRODUCT_NAME} home`} className="rz-desk-nav mx-auto mb-6 flex w-fit max-w-full items-center gap-1 rounded-full border border-border bg-card/80 p-1.5 backdrop-blur-xl">
          <Link to="/home" aria-label={`${PRODUCT_NAME} home`} className="rz-desk-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground">
            <img src={rhozelandMark} alt="Rhozeland" width={24} height={24} className="h-6 w-6 object-contain" />
          </Link>
        </nav>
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
