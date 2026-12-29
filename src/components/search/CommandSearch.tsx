/**
 * Command palette search. Pages stay visible. Pitches, creators, and projects
 * appear after two characters, including Cozal: Live Run.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Calendar, Coins, FolderKanban, Search, Settings as SettingsIcon, ShoppingBag, User, Users } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { supabase } from "@/integrations/supabase/client";
import { listLivePitches } from "@/lib/pitch-db";
import { NAV_SHORTCUTS, formatChord, formatLeader } from "@/lib/nav-shortcuts";

const PAGES: { name: string; path: string; icon: typeof Search; keywords?: string[] }[] = [
  { name: "Home", path: "/home", icon: Search, keywords: ["start", "toronto"] },
  { name: "Projects", path: "/pitch?view=grid", icon: Search, keywords: ["pitch", "back", "pledge", "projects"] },
  { name: "Backed", path: "/pitch/pledges", icon: FolderKanban, keywords: ["pledges", "receipts", "backed"] },
  { name: "Account", path: "/settings", icon: SettingsIcon, keywords: ["account", "profile"] },
  { name: "Collab", path: "/collab", icon: Users, keywords: ["jobs", "collaborate", "partners", "brand", "listings"] },
  { name: "Backer desk", path: "/backer", icon: Coins, keywords: ["back", "coingecko", "devnet", "sol"] },
  { name: "Messages", path: "/messages", icon: User, keywords: ["dms", "inbox", "conversations", "chat"] },
  { name: "Subscriptions", path: "/subscriptions", icon: Coins, keywords: ["subscribe", "tiers", "creators", "back"] },
  { name: "Events", path: "/discover?view=events", icon: Calendar, keywords: ["shows", "tickets", "happening"] },
  { name: "Spaces", path: "/discover?view=spaces", icon: Building2, keywords: ["studios", "venues", "rooms"] },
  { name: "Settings", path: "/settings", icon: SettingsIcon, keywords: ["account", "profile", "wallet"] },
];

export function CommandSearch({ open, onOpenChange, onGo }: { open: boolean; onOpenChange: (open: boolean) => void; onGo: (path: string) => void }) {
  const [searchQuery, setSearchQuery] = useState("");
  const trimmedQuery = searchQuery.trim();
  const safeQuery = safeSearch(trimmedQuery);
  const queryEnabled = open && safeQuery.length >= 2;
  const hits = useSearchHits(safeQuery, queryEnabled);

  useEffect(() => {
    if (!open) setSearchQuery("");
  }, [open]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false}>
      <CommandInput placeholder="Search creators, pitches, and projects..." value={searchQuery} onValueChange={setSearchQuery} />
      <CommandList>
        <CommandEmpty>{queryEnabled ? "No results found." : "Type to search the network."}</CommandEmpty>
        <CommandGroup heading="Pages">
          {PAGES.filter((page) => pageMatches(page, trimmedQuery)).map((page) => <PageHit key={page.path} page={page} onGo={onGo} />)}
        </CommandGroup>
        <SearchHits hits={hits} enabled={queryEnabled} onGo={onGo} />
      </CommandList>
    </CommandDialog>
  );
}

function safeSearch(query: string) {
  return query.replace(/[,():"'%*\\]/g, " ").replace(/\s+/g, " ").trim();
}

/** Live rows for the palette. Each query stays off until the visitor types two characters. */
function useSearchHits(safeQuery: string, enabled: boolean) {
  const studios = useQuery({
    queryKey: ["search-studios", safeQuery],
    queryFn: async () => {
      const { data } = await supabase.from("studios").select("id, name, city, category").eq("is_active", true).eq("status", "approved").or(`name.ilike.%${safeQuery}%,city.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%`).limit(5);
      return data ?? [];
    },
    enabled,
  });
  const listings = useQuery({
    queryKey: ["search-listings", safeQuery],
    queryFn: async () => {
      const { data } = await supabase.from("marketplace_listings").select("id, title, category, description").eq("is_active", true).or(`title.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%`).limit(5);
      return data ?? [];
    },
    enabled,
  });
  const pitches = useQuery({
    queryKey: ["search-pitches", safeQuery],
    queryFn: async () => {
      const rows = await listLivePitches();
      const q = safeQuery.toLowerCase();
      return rows.filter((pitch) => `${pitch.title} ${pitch.slug} ${pitch.summary}`.toLowerCase().includes(q)).slice(0, 6);
    },
    enabled,
  });
  const profiles = useQuery({
    queryKey: ["search-profiles", safeQuery],
    queryFn: async () => {
      const q = safeQuery.replace(/^@/, "");
      const { data } = await supabase.from("profiles").select("user_id, display_name, username").eq("is_public", true).or(`display_name.ilike.%${q}%,username.ilike.%${q}%`).limit(5);
      return data ?? [];
    },
    enabled,
  });
  const coins = useQuery({
    queryKey: ["search-coins", safeQuery],
    queryFn: async () => {
      const { data } = await supabase.from("coin_launches").select("id, ticker, name, mint_address").neq("status", "cancelled").or(`ticker.ilike.%${safeQuery}%,name.ilike.%${safeQuery}%,mint_address.ilike.%${safeQuery}%`).limit(5);
      return data ?? [];
    },
    enabled,
  });
  const events = useQuery({
    queryKey: ["search-events", safeQuery],
    queryFn: async () => {
      const { data } = await supabase.from("events").select("id, title, venue_name, starts_at").eq("status", "published").or(`title.ilike.%${safeQuery}%,venue_name.ilike.%${safeQuery}%`).limit(5);
      return data ?? [];
    },
    enabled,
  });
  return {
    studios: studios.data ?? [],
    listings: listings.data ?? [],
    pitches: pitches.data ?? [],
    profiles: profiles.data ?? [],
    coins: coins.data ?? [],
    events: events.data ?? [],
  };
}

function SearchHits({ hits, enabled, onGo }: { hits: ReturnType<typeof useSearchHits>; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <>
      <StudioHits rows={hits.studios} enabled={enabled} onGo={onGo} />
      <ListingHits rows={hits.listings} enabled={enabled} onGo={onGo} />
      <PitchHits rows={hits.pitches} enabled={enabled} onGo={onGo} />
      <ProfileHits rows={hits.profiles} enabled={enabled} onGo={onGo} />
      <CoinHits rows={hits.coins} enabled={enabled} onGo={onGo} />
      <EventHits rows={hits.events} enabled={enabled} onGo={onGo} />
    </>
  );
}

function StudioHits({ rows, enabled, onGo }: { rows: { id: string; name: string }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Spaces">
      {rows.map((studio) => (
        <CommandItem key={studio.id} onSelect={() => onGo(`/studios/${studio.id}`)}>
          <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
          {studio.name}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function ListingHits({ rows, enabled, onGo }: { rows: { id: string; title: string }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Marketplace">
      {rows.map((listing) => (
        <CommandItem key={listing.id} onSelect={() => onGo(`/creators/${listing.id}`)}>
          <ShoppingBag className="mr-2 h-4 w-4 text-muted-foreground" />
          {listing.title}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function PitchHits({ rows, enabled, onGo }: { rows: { id: string; title: string; slug: string }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Pitches">
      {rows.map((pitch) => (
        <CommandItem key={pitch.id} value={`${pitch.title} ${pitch.slug}`} onSelect={() => onGo(`/pitch/${pitch.slug || pitch.id}`)}>
          <FolderKanban className="mr-2 h-4 w-4 text-muted-foreground" />
          {pitch.title}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function ProfileHits({ rows, enabled, onGo }: { rows: { user_id: string; display_name: string | null; username: string | null }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Creators">
      {rows.map((profile) => (
        <CommandItem key={profile.user_id} value={`${profile.display_name ?? ""} @${profile.username ?? ""} ${profile.user_id}`} onSelect={() => onGo(`/profiles/${profile.user_id}`)}>
          <User className="mr-2 h-4 w-4 text-muted-foreground" />
          {profile.display_name || (profile.username ? `@${profile.username}` : "Untitled")}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function CoinHits({ rows, enabled, onGo }: { rows: { id: string; ticker: string; name: string | null; mint_address: string | null }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Coins">
      {rows.map((coin) => (
        <CommandItem key={coin.id} value={`$${coin.ticker} ${coin.name ?? ""}`} onSelect={() => onGo(`/coin/${coin.mint_address || coin.ticker}`)}>
          <Coins className="mr-2 h-4 w-4 text-emerald-500" />
          ${coin.ticker}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function EventHits({ rows, enabled, onGo }: { rows: { id: string; title: string; venue_name: string | null }[]; enabled: boolean; onGo: (path: string) => void }) {
  return (
    <ResultGroup show={enabled && rows.length > 0} heading="Events">
      {rows.map((event) => (
        <CommandItem key={event.id} value={`${event.title} ${event.venue_name ?? ""}`} onSelect={() => onGo(`/spaces/events/${event.id}`)}>
          <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
          {event.title}
        </CommandItem>
      ))}
    </ResultGroup>
  );
}

function pageMatches(page: { name: string; path: string; keywords?: string[] }, query: string) {
  if (!query) return true;
  const q = query.toLowerCase();
  return page.name.toLowerCase().includes(q) || page.path.toLowerCase().includes(q) || (page.keywords ?? []).some((keyword) => keyword.toLowerCase().includes(q));
}

function PageHit({ page, onGo }: { page: (typeof PAGES)[number]; onGo: (path: string) => void }) {
  const shortcut = NAV_SHORTCUTS.find((item) => item.path === page.path);
  return (
    <CommandItem value={`${page.name} ${page.path} ${(page.keywords ?? []).join(" ")}`} onSelect={() => onGo(page.path)}>
      <page.icon className="mr-2 h-4 w-4 text-muted-foreground" />
      {page.name}
      {shortcut && (
        <span className="ml-auto flex items-center gap-1">
          <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">{formatChord(shortcut.chord)}</kbd>
          <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">{formatLeader(shortcut.leaderKey)}</kbd>
        </span>
      )}
    </CommandItem>
  );
}

function ResultGroup({ show, heading, children }: { show: boolean; heading: string; children: React.ReactNode }) {
  if (!show) return null;
  return <CommandGroup heading={heading}>{children}</CommandGroup>;
}
