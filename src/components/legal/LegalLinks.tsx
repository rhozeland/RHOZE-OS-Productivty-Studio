/**
 * The three pages a backer can open before paying.
 * Used in the app footer and inside Back this.
 */
import { Link } from "react-router-dom";

export const LEGAL_LINKS = [
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
  { to: "/refunds", label: "Refunds" },
] as const;

export function LegalLinks({ className = "" }: { className?: string }) {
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
