/**
 * The three pages a backer can open before paying.
 * Used in the app footer and inside Back this.
 */
import { Link, useLocation } from "react-router-dom";

export const LEGAL_LINKS = [
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
  { to: "/refunds", label: "Refunds" },
] as const;

/** The pitch desk already prints these links. The layout copy would be a second footer. */
function pitchDeskHasFooter(pathname: string, search: string): boolean {
  if (pathname.endsWith("/studio")) return false;
  if (pathname.startsWith("/pitch/")) return true;
  return pathname === "/pitch" && (search.includes("view=grid") || search.includes("from=rhozeland"));
}

export function LegalLinks({ className = "", always = false }: { className?: string; always?: boolean }) {
  const { pathname, search } = useLocation();
  if (!always && pitchDeskHasFooter(pathname, search)) return null;
  return (
    <nav aria-label="Legal" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${className}`}>
      {LEGAL_LINKS.map((link) => (
        <Link key={link.to} to={link.to} className="underline underline-offset-4 hover:text-foreground">
          {link.label}
        </Link>
      ))}
      <a href="mailto:support@rhozeland.com" className="underline underline-offset-4 hover:text-foreground">
        support@rhozeland.com
      </a>
    </nav>
  );
}
