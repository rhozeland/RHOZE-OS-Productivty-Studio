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

export function LegalLinks({ className = "", always = false }: { className?: string; always?: boolean }) {
  // Policies live in Settings; keep explicit access during pledge acceptance.
  if (!always) return null;
  return (
    <nav aria-label="Legal" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-5 ${className}`}>
      {LEGAL_LINKS.map((link) => (
        <Link key={link.to} to={link.to} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">
          {link.label}
        </Link>
      ))}
      <a href="mailto:support@rhozeland.com" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">
        support@rhozeland.com
      </a>
    </nav>
  );
}
