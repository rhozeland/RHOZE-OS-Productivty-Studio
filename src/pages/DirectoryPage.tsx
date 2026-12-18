/**
 * Public directory. Browsing needs no account.
 * Connect opens the project. A write action is the only place sign-in appears.
 */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
      <div className="mt-4 flex max-w-full gap-2 overflow-x-auto" role="group" aria-label="Directory categories">
        {DIRECTORY_CATEGORIES.map((item) => (
          <SelectPill key={item} active={category === item} layoutId="directory-category" onClick={() => setCategory(item)}>
            {item}
          </SelectPill>
        ))}
      </div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {rows.map((entry) => (
          <li key={entry.id} className="rounded-3xl border border-border bg-white/80 p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{entry.category}</p>
            <h2 className="mt-1 text-2xl font-medium">{entry.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{entry.blurb}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {entry.href.startsWith("http") ? (
                <a href={entry.href} className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">
                  Visit the creative house
                </a>
              ) : (
                <Link to={entry.href} className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm text-white">
                  Collaborate
                </Link>
              )}
              {entry.href.startsWith("http") ? (
                <a
                  href={entry.href}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm"
                  onClick={(event) => {
                    if (!requireAuth("Sign in to connect")) event.preventDefault();
                  }}
                >
                  Connect
                </a>
              ) : (
                <Link
                  to={entry.href}
                  className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm"
                  onClick={(event) => {
                    if (!requireAuth("Sign in to connect")) event.preventDefault();
                  }}
                >
                  Connect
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
