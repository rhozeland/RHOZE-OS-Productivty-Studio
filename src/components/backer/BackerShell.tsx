/** Shared light desk canvas; each project keeps the same palette across pages. */
import type { ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { HeartHandshake, Image, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import rhozelandMark from "@/assets/logo.png";
import CoinGeckoCredit from "./CoinGeckoCredit";

const PALETTES = ["Aurora", "Solar", "Lagoon", "Bloom", "Ultraviolet"] as const;

export function projectPalette(projectId: string) {
  let hash = 2166136261;
  for (const char of projectId.toLowerCase()) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return PALETTES[(hash >>> 0) % PALETTES.length];
}

const BackerShell = ({ children, hasPrice = false, wide = false }: { children: ReactNode; hasPrice?: boolean; wide?: boolean }) => {
  const { projectId } = useParams();
  const { pathname } = useLocation();
  const palette = projectPalette(projectId || "rhozeland-backer");
  const tabs = [
    { label: "Pitch Room", icon: Image, to: "/pitch", active: pathname === "/pitch" || pathname.startsWith("/pitch/") },
    { label: "Back", icon: HeartHandshake, to: projectId ? `/backer/${projectId}` : "/backer", active: pathname.startsWith("/backer") },
    { label: "Collab", icon: UsersRound, to: projectId ? `/collab/${projectId}` : "", active: pathname.startsWith("/collab/") },
  ];

  return (
    <div className="backer-wash rz-desk -mx-4 -mt-4 min-h-[70vh] px-4 pb-10 pt-6 text-foreground md:-mx-8 md:px-8" data-palette={palette.toLowerCase()}>
      <div className={`rz-desk-content mx-auto max-w-lg ${wide ? "md:max-w-5xl" : "md:max-w-3xl"}`}>
        <nav aria-label="RhozeOS desk" className="rz-desk-nav mx-auto mb-6 flex w-fit max-w-full items-center gap-1 rounded-full border border-border bg-card/80 p-1.5 backdrop-blur-xl">
          <Link to="/backer" aria-label="Rhozeland Backer home" className="rz-desk-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-foreground">
            <img src={rhozelandMark} alt="Rhozeland" width={24} height={24} className="h-6 w-6 object-contain" />
          </Link>
          {tabs.map(({ label, icon: Icon, to, active }) => to ? (
            <Button key={label} asChild variant={active ? "default" : "ghost"} size="sm" className={`rz-desk-tab gap-1.5 rounded-full px-3 ${active ? "rz-desk-tab-active" : ""}`}>
              <Link to={to} aria-current={active ? "page" : undefined}><Icon className="h-3.5 w-3.5" />{label}</Link>
            </Button>
          ) : (
            <Button key={label} variant="ghost" size="sm" disabled className="rz-desk-tab gap-1.5 rounded-full px-3"><Icon className="h-3.5 w-3.5" />{label}</Button>
          ))}
        </nav>
        <div className="mb-7 flex flex-wrap items-center justify-between gap-2">
          <Link to="/backer" className="rz-desk-meta">RhozeOS · Rhozeland</Link>
          <span className="rz-desk-meta">Palette · {palette}</span>
        </div>
        <div className="rz-desk-body">{children}</div>
        <footer className="rz-desk-footer mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-border bg-card/70 px-5 py-4 sm:rounded-full text-xs text-muted-foreground">
          <a href="https://rhozeland.com" className="transition-colors hover:text-foreground">Created with Rhozeland</a>
          {hasPrice && <CoinGeckoCredit />}
        </footer>
      </div>
    </div>
  );
};

export default BackerShell;
