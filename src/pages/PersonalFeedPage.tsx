import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Heart, RefreshCw, Rss, Sparkles, Users } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { spring } from "@/lib/motion";
import { loadFeedNetwork, loadPersonalFeed, type FeedCursor, type FeedKind, type FeedScope, type PersonalFeedItem, type FeedProfile } from "@/lib/personal-feed";

export default function PersonalFeedPage() {
  const { user, loading } = useAuth();
  const { requireAuth } = useAuthGate();
  const [params, setParams] = useSearchParams();
  const scope: FeedScope = params.get("scope") === "following" ? "following" : params.get("scope") === "supporting" ? "supporting" : "all";
  const kind: FeedKind = params.get("kind") === "updates" ? "updates" : params.get("kind") === "works" ? "works" : "all";
  const setFilter = (key: string, value: string) => setParams((prev) => { const next = new URLSearchParams(prev); if (value === "all") next.delete(key); else next.set(key, value); return next; });
  const network = useQuery({ queryKey: ["feed-network", user?.id], queryFn: () => loadFeedNetwork(user!.id), enabled: !!user, staleTime: 30_000, refetchInterval: 60_000 });
  const feed = useInfiniteQuery({
    queryKey: ["personal-feed", user?.id, scope, kind, network.data],
    queryFn: ({ pageParam }) => loadPersonalFeed(network.data!, scope, kind, pageParam),
    initialPageParam: null as FeedCursor | null,
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: !!user && !!network.data,
    staleTime: 30_000, refetchInterval: 60_000,
  });
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];
  const people = network.data?.profiles ?? [];
  const busy = loading || (!!user && (network.isPending || (network.isSuccess && feed.isPending)));
  const failed = network.isError || feed.isError;
  const refresh = async () => { await network.refetch(); await feed.refetch(); };

  return (
    <div className="rz-personal-feed mx-auto max-w-6xl text-foreground">
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">Your corner of Rhoze</p>
          <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">Feed<span className="text-brand-pink">.</span></h1>
          <p className="mt-3 max-w-lg text-sm font-light leading-relaxed text-muted-foreground">The people you follow. The work you support.<br />Everything they’re sharing, in one place.</p>
        </div>
        {user && <Button variant="outline" size="icon" aria-label="Refresh feed" disabled={network.isFetching || feed.isFetching} onClick={() => void refresh()}><RefreshCw className={network.isFetching || feed.isFetching ? "animate-spin" : ""} /></Button>}
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <section className="rz-feed-glass p-3 sm:p-4" aria-label="Feed filters">
            <div role="group" aria-label="People in your feed" className="flex flex-wrap gap-2">
              {([["all", "For you"], ["following", "Following"], ["supporting", "Supporting"]] as const).map(([key, label]) => <FilterButton key={key} active={scope === key} onClick={() => setFilter("scope", key)}>{label}</FilterButton>)}
            </div>
            <div role="group" aria-label="Types of activity" className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
              {([["all", "Everything"], ["updates", "Updates"], ["works", "Works"]] as const).map(([key, label]) => <FilterButton key={key} active={kind === key} onClick={() => setFilter("kind", key)} quiet>{label}</FilterButton>)}
            </div>
          </section>

          {!loading && !user && <section className="rz-feed-glass px-6 py-10 sm:p-10">
            <span className="rz-feed-icon"><Rss className="h-6 w-6" /></span>
            <h2 className="mt-5 text-2xl font-medium tracking-tight">A feed that feels like you.</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Sign in to see new work and project updates from the people you follow and support. No unrelated posts, just your circle.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Button onClick={() => requireAuth("Sign in to see your personal feed.")}>Sign in for your feed</Button><Button asChild variant="outline"><Link to="/directory">Find people <ArrowUpRight /></Link></Button></div>
          </section>}

          {busy && <div role="status" aria-label="Loading your feed" className="space-y-5">{[0, 1, 2].map((i) => <div key={i} className="rz-feed-glass animate-pulse p-5"><div className="h-11 w-44 rounded-full bg-muted" /><div className="mt-5 h-4 w-3/4 rounded-full bg-muted" /><div className="mt-3 h-32 rounded-2xl bg-muted" /></div>)}</div>}
          {failed && <section role="alert" className="rz-feed-glass p-6"><h2 className="text-lg font-medium">Your feed couldn’t load.</h2><p className="mt-2 text-sm text-muted-foreground">Please try again. Your follows and support haven’t changed.</p><Button variant="outline" className="mt-4" onClick={() => void refresh()}>Try again</Button></section>}
          {user && !busy && !failed && items.length === 0 && <section className="rz-feed-glass p-6 sm:p-9">
            <span className="rz-feed-icon"><Sparkles className="h-6 w-6" /></span>
            <h2 className="mt-5 text-2xl font-medium">{people.length ? "You’re all caught up." : "Your circle starts here."}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{people.length ? "No posts match this view yet. New works and shared project updates will appear here." : "Follow a creator or support a project. Their new work and shared updates will fill this space."}</p>
            <div className="mt-5 flex flex-wrap gap-3"><Button asChild><Link to="/directory">Find people <Users /></Link></Button><Button asChild variant="outline"><Link to="/pitch">Explore projects <ArrowUpRight /></Link></Button></div>
          </section>}
          {items.length > 0 && <ol aria-label="Your personalized feed" className="space-y-5">{items.map((item) => <FeedCard key={item.id} item={item} profile={people.find((person) => person.user_id === item.authorId)} />)}</ol>}
          {feed.hasNextPage && <div className="flex justify-center"><Button variant="outline" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? "Loading more…" : "Load more"}</Button></div>}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Your circle">
          <section className="rz-feed-glass p-5">
            <div className="flex items-center gap-2"><Users className="h-4 w-4 text-brand-pink" /><h2 className="text-sm font-medium">Your circle</h2></div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">A little closer to the people behind the work.</p>
            {user && network.data && <dl className="mt-5 grid grid-cols-2 gap-3"><div><dt className="text-xs text-muted-foreground">Following</dt><dd className="mt-1 text-2xl tabular-nums">{network.data.following.length}</dd></div><div><dt className="text-xs text-muted-foreground">Supporting</dt><dd className="mt-1 text-2xl tabular-nums">{network.data.supporting.length}</dd></div></dl>}
            {people.length > 0 && <ul className="mt-4 space-y-3 border-t border-border pt-4">{people.slice(0, 6).map((person) => <li key={person.user_id}><Link to={`/profiles/${person.user_id}`} className="flex min-h-11 items-center gap-3 rounded-2xl"><PersonAvatar profile={person} /><span className="min-w-0 flex-1 truncate text-sm">{person.display_name || person.username || "Creator"}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" /></Link></li>)}</ul>}
            <Link to="/directory" className="mt-4 inline-flex min-h-11 items-center gap-2 text-xs font-medium">Discover people <ArrowUpRight className="h-3.5 w-3.5" /></Link>
          </section>
          <section className="rz-feed-glass p-5"><Heart className="h-4 w-4 text-brand-pink" /><h2 className="mt-3 text-sm font-medium">Stay close to the process.</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Works from your circle and shared project updates, newest first. Your feed checks for updates while you’re here.</p><Link to="/pitch" className="mt-4 inline-flex min-h-11 items-center gap-2 text-xs font-medium">Find a project to back <ArrowUpRight className="h-3.5 w-3.5" /></Link></section>
        </aside>
      </div>
    </div>
  );
}

function FilterButton({ active, quiet, onClick, children }: { active: boolean; quiet?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" data-liquid-keep="native" aria-pressed={active} onClick={onClick} className={`min-h-11 rounded-full border px-4 text-xs font-medium transition-colors ${active ? quiet ? "border-foreground/15 bg-foreground/10 text-foreground" : "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}>{children}</button>;
}
function PersonAvatar({ profile }: { profile?: FeedProfile }) {
  return <Avatar className="h-10 w-10 shrink-0 border border-border shadow-sm"><AvatarImage src={profile?.avatar_url ?? undefined} /><AvatarFallback className="bg-secondary text-sm text-foreground">{(profile?.display_name || profile?.username || "C").slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>;
}
function FeedCard({ item, profile }: { item: PersonalFeedItem; profile?: FeedProfile }) {
  const reduce = useReducedMotion();
  const label = item.type === "work" ? "New work" : "Project update";
  const at = new Date(item.at);
  return <motion.li initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
    <article className="rz-feed-glass overflow-hidden p-5 sm:p-6">
      <header className="flex items-start gap-3">
        <Link to={`/profiles/${item.authorId}`} aria-label={`View ${profile?.display_name || profile?.username || "creator"}`}><PersonAvatar profile={profile} /></Link>
        <div className="min-w-0 flex-1"><Link to={`/profiles/${item.authorId}`} className="block truncate text-sm font-medium">{profile?.display_name || profile?.username || "Creator"}</Link><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground"><span>{label}</span><span aria-hidden>·</span><time dateTime={item.at}>{Number.isNaN(at.getTime()) ? "Recently" : formatDistanceToNow(at, { addSuffix: true })}</time></div></div>
        <span className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[10px] text-muted-foreground">{item.supporting ? "Supporting" : "Following"}</span>
      </header>
      {item.projectTitle && <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.14em] text-brand-pink">{item.projectTitle}</p>}
      <h2 className={`${item.projectTitle ? "mt-2" : "mt-5"} text-xl font-medium leading-tight tracking-tight`}><Link to={item.href}>{item.title}</Link></h2>
      {item.body && <p className="mt-3 whitespace-pre-wrap break-words text-sm font-light leading-relaxed text-foreground/85">{item.body}</p>}
      {(item.image || (item.media && item.mediaType === "image")) && <Link to={item.href} className="rz-feed-media mt-5 block overflow-hidden rounded-2xl"><img src={item.image || item.media!} alt={item.title} loading="lazy" className="max-h-[420px] w-full object-cover" /></Link>}
      {item.media && item.mediaType === "audio" && <audio aria-label={item.title} controls preload="none" src={item.media} className="mt-5 h-12 w-full" />}
      {/* Feed clips fill the same card as stills, so a tall video does not sit in side bars. */}
      {item.media && item.mediaType === "video" && <video aria-label={item.title} controls playsInline preload="none" poster={item.image ?? undefined} src={item.media} className="rz-feed-media mt-5 max-h-[420px] w-full rounded-2xl object-cover" />}
      <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"><span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">{item.supporting ? <Heart className="h-3.5 w-3.5 text-brand-pink" /> : <Users className="h-3.5 w-3.5" />}{item.supporting ? "From work you support" : "From your following"}</span><Link to={item.href} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium">{item.type === "work" ? "View work" : "Open project"}<ArrowUpRight className="h-3.5 w-3.5" /></Link></footer>
    </article>
  </motion.li>;
}