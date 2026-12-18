import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Award, FileText, Heart, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadUnifiedLeaderboard } from "@/lib/leaderboardSource";
import {
  PROJECT_POINT_AMOUNTS,
  isAppLeaderboardPerson,
  leaderboardHref,
  type BoardPerson,
} from "@/lib/leaderboard";
import { cn } from "@/lib/utils";

const EARN_ACTIONS = [
  {
    title: "Like a published project",
    amount: PROJECT_POINT_AMOUNTS.project_like,
    href: "https://rhozeland.com/discover.html",
    Icon: Heart,
  },
  {
    title: "Publish a project",
    amount: PROJECT_POINT_AMOUNTS.release_published,
    href: "https://rhozeland.com/create.html",
    Icon: FileText,
  },
  {
    title: "Apply to an open role",
    amount: PROJECT_POINT_AMOUNTS.role_application,
    href: "https://rhozeland.com/discover.html?filter=open-roles",
    Icon: Users,
  },
] as const;

const CreatorPassLeaderboard = ({ userId }: { userId: string }) => {
  const [search, setSearch] = useState("");
  const board = useQuery({
    queryKey: ["unified-leaderboard", userId],
    queryFn: () => loadUnifiedLeaderboard(userId),
  });

  const people = board.data?.people;
  const self = board.data?.self ?? null;
  const filtered = useMemo(() => {
    const list = people ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((person) => person.name.toLowerCase().includes(needle));
  }, [people, search]);

  return (
    <section className="surface-card overflow-hidden text-foreground" aria-label="Contribution leaderboard">
      <header className="flex flex-col gap-3 border-b border-border px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted-foreground">Rhozeland</p>
          <h2 className="font-display text-3xl text-foreground">Top movers</h2>
        </div>
        <span className="w-fit rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
          All-time points
        </span>
      </header>

      <div className="grid gap-8 px-5 py-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(260px,1fr)]">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Find a contributor"
              placeholder="Find a contributor"
              className="h-9 max-w-xs bg-background text-foreground placeholder:text-muted-foreground"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0 text-foreground"
              title="Refresh leaderboard"
              aria-label="Refresh leaderboard"
              disabled={board.isFetching}
              onClick={() => board.refetch()}
            >
              <RefreshCw className={cn("h-4 w-4", board.isFetching && "animate-spin")} />
            </Button>
          </div>

          {board.isError ? (
            <p role="alert" className="py-8 text-center text-sm text-foreground">
              Some points couldn&apos;t load. Please try again.
            </p>
          ) : board.isLoading ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">
              Loading points…
            </p>
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="w-full border-collapse text-sm text-foreground">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    <th scope="col" className="w-14 py-3 pr-2 font-medium">Rank</th>
                    <th scope="col" className="py-3 pr-2 font-medium">Person</th>
                    <th scope="col" className="py-3 text-right font-medium">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((person, index) => (
                    <LeaderboardRow key={person.key} person={person} rank={index + 1} highlight={self?.key === person.key} />
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {search ? "No contributors match your search." : "No public contributions yet."}
                </p>
              )}
            </div>
          )}

          <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
            Includes recorded community points and earned project points from rhozeland.com
            {board.data?.appBoardAvailable
              ? ", plus public reward credits earned on rhozeland.app."
              : ". Public reward credits earned on rhozeland.app join this list for members who are not already on it."}{" "}
            Community points are not a token balance. Private accounts stay off the list.
          </p>
        </div>

        <aside className="border-border lg:border-l lg:pl-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-md border border-border text-foreground">
              <Award className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-display text-lg text-foreground">Your points</h3>
              <p className="text-xs text-muted-foreground">All-time on this board</p>
            </div>
          </div>
          {self ? (
            <p className="font-display text-3xl text-foreground">{self.points.toLocaleString()}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              You are not on the public list yet. Points show up when you earn them on rhozeland.com, or when your public profile earns reward credits here.
            </p>
          )}
          <Button variant="outline" className="mt-4 w-full text-foreground" asChild>
            <Link to={`/profiles/${userId}`}>My profile</Link>
          </Button>

          <div className="mt-6 border-t border-border pt-4">
            <h3 className="mb-2 text-sm font-medium text-foreground">Earn on projects</h3>
            <ul className="space-y-1">
              {EARN_ACTIONS.map(({ title, amount, href, Icon }) => (
                <li key={title}>
                  <a
                    href={href}
                    className="flex items-center gap-2 rounded-md px-1 py-2 text-sm text-foreground hover:bg-muted"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{title}</span>
                    <b className="tabular-nums">+{amount}</b>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Once per project publication or like, and per submitted application. Private accounts stay off the public list.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
};

const LeaderboardRow = ({
  person,
  rank,
  highlight,
}: {
  person: BoardPerson;
  rank: number;
  highlight: boolean;
}) => {
  const href = leaderboardHref(person.href);
  const initials = person.name.slice(0, 1).toUpperCase() || "?";
  const subtitle = person.historical
    ? "Community points"
    : isAppLeaderboardPerson(person)
      ? "App rewards"
      : null;

  const identity = (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-[#F4F6F7] text-sm font-medium text-[#231F20]">
        {person.photo ? (
          <img src={person.photo} alt="" className="h-full w-full object-cover" />
        ) : (
          initials
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-foreground">{person.name}</span>
        {subtitle && <span className="block text-[11px] text-muted-foreground">{subtitle}</span>}
      </span>
    </span>
  );

  return (
    <tr className={cn("border-b border-border", highlight && "rhoze-gradient-soft")}>
      <td className="py-3 pr-2 align-middle">
        {rank === 1 ? (
          <span className="grid h-7 w-7 place-items-center rounded-full rhoze-gradient text-sm font-semibold text-[#231F20]">
            {rank}
          </span>
        ) : (
          <span className="grid h-7 w-7 place-items-center text-sm font-medium text-foreground">{rank}</span>
        )}
      </td>
      <td className="py-3 pr-2 align-middle">
        {href?.startsWith("/profiles/") ? (
          <Link to={href} className="block text-foreground hover:underline">
            {identity}
          </Link>
        ) : href ? (
          <a href={href} className="block text-foreground hover:underline">
            {identity}
          </a>
        ) : (
          identity
        )}
      </td>
      <td className="py-3 text-right align-middle font-semibold tabular-nums text-foreground">
        {person.points.toLocaleString()}
      </td>
    </tr>
  );
};

export default CreatorPassLeaderboard;
