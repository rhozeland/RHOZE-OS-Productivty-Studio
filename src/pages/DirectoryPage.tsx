/**
 * Public directory. Browsing needs no account.
 * Connect opens the project. A write action is the only place sign-in appears.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, UserPlus } from "lucide-react";
import { useAuthGate } from "@/components/AuthGateDialog";
import { SelectPill } from "@/components/motion/Tactile";
import { DIRECTORY_CATEGORIES, DIRECTORY_ENTRIES } from "@/lib/rhozeland-projects";

const DirectoryPage = () => {
  const { requireAuth } = useAuthGate();
  const [category, setCategory] = useState<(typeof DIRECTORY_CATEGORIES)[number]>("All");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return DIRECTORY_ENTRIES.filter((entry) => {
      const categoryOk = category === "All" || entry.category === category;
      const text = `${entry.name} ${entry.blurb} ${entry.category}`.toLowerCase();
      return categoryOk && (!needle || text.includes(needle));
    });
  }, [category, query]);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-4xl font-medium tracking-tight sm:text-5xl">Directory</h1>
      <p className="mt-3 max-w-xl text-base text-muted-foreground">
        Brands, artists, businesses, and investors in Rhozeland. Look around freely.
      </p>
      <label className="mt-6 block">
        <span className="sr-only">Search the directory</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search names"
          className="h-11 w-full max-w-md rounded-full border border-white/70 bg-white/45 px-4 text-sm shadow-[inset_0_1px_1px_rgba(255,255,255,0.7)] backdrop-blur-xl"
        />
      </label>
      <div className="mt-4 flex max-w-full flex-wrap gap-2" role="group" aria-label="Directory categories">
        {DIRECTORY_CATEGORIES.map((item) => (
          <SelectPill key={item} active={category === item} layoutId="directory-category" onClick={() => setCategory(item)}>
            {item}
          </SelectPill>
        ))}
      </div>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2">
        {rows.map((entry) => (
          <li key={entry.id} className="rz-directory-card flex min-w-0 items-center gap-4 rounded-3xl p-5 sm:p-6">
            <span aria-hidden="true" className="rz-directory-monogram flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-medium">
              {entry.name.split(" ").slice(0, 2).map((word) => word[0]).join("")}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-medium tracking-tight sm:text-2xl">{entry.name}</h2>
              <p className="mt-2 text-xs text-muted-foreground">{entry.category}</p>
            </div>
            <div className="flex shrink-0 flex-col gap-2">
              {entry.href.startsWith("http") ? (
                <a href={entry.href} aria-label="Visit the creative house" title="Visit the creative house" className="rz-directory-action">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <Link to={entry.href} aria-label="Collaborate" title="Collaborate" className="rz-directory-action">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
              {entry.href.startsWith("http") ? (
                <a
                  href={entry.href}
                  aria-label="Connect"
                  title="Connect"
                  className="rz-directory-action"
                  onClick={(event) => {
                    if (!requireAuth("Sign in to connect")) event.preventDefault();
                  }}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <Link
                  to={entry.href}
                  aria-label="Connect"
                  title="Connect"
                  className="rz-directory-action"
                  onClick={(event) => {
                    if (!requireAuth("Sign in to connect")) event.preventDefault();
                  }}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p className="mt-8 text-sm text-muted-foreground">Nothing matches that search.</p>}
    </div>
  );
};

export default DirectoryPage;
