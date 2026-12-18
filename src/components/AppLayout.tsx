import { onboardingRoute } from "@/lib/account-onboarding";
import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link, NavLink, useLocation } from "react-router-dom";
import { Outlet } from "react-router-dom";
import AppSidebar from "@/components/AppSidebar";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
// NotificationBell retired v10.5 — notifications now live inside InboxDrawer tabs.
import WalletButton from "@/components/WalletButton";

import RoomsBottomNav from "@/components/RoomsBottomNav";
import MobileBottomNav from "@/components/MobileBottomNav";
import InboxDrawer from "@/components/InboxDrawer";
import NotificationsBell from "@/components/NotificationsBell";

// FlowLauncher (floating FAB) retired — Flow is now reachable via the Hub view toggle + HubFlowWidget.
// DockBar retired in v7 (post phase-2) — navigation happens via the left side nav + global ⌘K search.
// v10.4: top-bar Inbox restored as a slide-out drawer sibling to NotificationBell (with unread ticker).
import { Workflow, Search, Building2, ShoppingBag, User, Users, FolderKanban, Calendar, Settings as SettingsIcon, LogOut, Coins, ChevronDown, Sun, Moon, Rss } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import InboxNavButton from "@/components/InboxNavButton";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { cn } from "@/lib/utils";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useRewardStreak } from "@/hooks/useRewardStreak";
import {
  NAV_ITEMS_BY_ID,
  type NavItem,
} from "@/config/navigation";
import { resolveNavLink } from "@/hooks/useNavLink";
import { useNavShortcuts } from "@/hooks/useNavShortcuts";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { NAV_SHORTCUTS, formatChord, formatLeader } from "@/lib/nav-shortcuts";
import { APP_ROUTE_PATHS } from "@/config/app-routes";
import { CelebrationProvider } from "@/components/hud/CelebrationProvider";

// Creator-first ordering: Discover, Flow, Creators, Works/Offerings,
// then Projects/Messages, then Events/Spaces (still searchable but
// demoted — they're how you support a creator, not destinations).
const PAGES: { name: string; path: string; icon: any; keywords?: string[] }[] = [
  { name: "Home", path: "/home", icon: Search, keywords: ["start", "toronto"] },
  { name: "Discover", path: "/pitch", icon: Search, keywords: ["pitch", "flow mode", "swipe", "back", "pledge", "explore"] },
  { name: "Directory", path: "/directory", icon: User, keywords: ["artists", "people", "profiles", "brands", "creators"] },
  { name: "Creators", path: "/directory", icon: User, keywords: ["artists", "people", "profiles"] },
  { name: "Offerings", path: "/marketplace", icon: ShoppingBag, keywords: ["marketplace", "services", "shop", "listings"] },
  { name: "Workspace", path: "/workspace", icon: FolderKanban, keywords: ["projects", "work", "collabs"] },
  { name: "Feed", path: "/feed", icon: Rss, keywords: ["flow", "posts", "swipe"] },
  { name: "Collab", path: "/collab", icon: Users, keywords: ["jobs", "collaborate", "partners", "brand", "listings"] },
  { name: "Backer desk", path: "/backer", icon: Coins, keywords: ["back", "coingecko", "devnet", "sol"] },
  { name: "Messages", path: "/messages", icon: User, keywords: ["dms", "inbox", "conversations", "chat"] },
  { name: "Subscriptions", path: "/subscriptions", icon: Coins, keywords: ["subscribe", "tiers", "creators", "back"] },
  { name: "Events", path: "/discover?view=events", icon: Calendar, keywords: ["shows", "tickets", "happening"] },
  { name: "Spaces", path: "/discover?view=spaces", icon: Building2, keywords: ["studios", "venues", "rooms"] },
  { name: "Settings", path: "/settings", icon: SettingsIcon, keywords: ["account", "profile", "wallet"] },
];

// Persistent top-nav links shown in header for both guests and signed-in users.
// Sourced from the central NAV_ITEMS config — the matchPaths there (e.g. Drops →
// `/droprooms` legacy alias) and the shared `isNavItemActive` helper guarantee
// consistent active styling across header, dock, and any future nav surfaces.
// Header chips removed — these surfaces are reachable via the sidebar / dock.
// Keeping the structure in place so re-enabling specific links is a one-line change.
const HEADER_NAV_IDS = [] as const;
const HEADER_NAV: NavItem[] = HEADER_NAV_IDS
  .map((id) => NAV_ITEMS_BY_ID[id])
  .filter(Boolean);

// Header label overrides (kept short for the top bar even if the dock uses
// a different label). Maps NavItem.id → header label.
const HEADER_LABELS: Record<string, string> = {
  hub: "Hub",
  droprooms: "Drops",
};

/**
 * Returns true if `navPath` matches one of the registered <Route> path
 * patterns. Handles dynamic segments (`:id`) and wildcards (`*`).
 */
const matchesRegisteredRoute = (navPath: string, routes: string[]): boolean => {
  return routes.some((route) => {
    // Strip wildcard suffix — `/droprooms/*` should match `/droprooms`.
    const base = route.replace(/\/\*$/, "");
    if (base === navPath) return true;
    // Compare segment-by-segment so `:id` matches anything non-empty.
    const navSegs = navPath.split("/").filter(Boolean);
    const routeSegs = base.split("/").filter(Boolean);
    if (navSegs.length !== routeSegs.length) return false;
    return routeSegs.every(
      (seg, i) => seg.startsWith(":") || seg === navSegs[i],
    );
  });
};

// Dev-only sanity check: warn once if any header nav item points to a path
// that has no matching <Route> in App.tsx. Catches future broken links when
// routes are renamed or removed without updating navigation config.
if (import.meta.env.DEV) {
  const broken = HEADER_NAV.filter(
    (item) => !matchesRegisteredRoute(item.path, APP_ROUTE_PATHS),
  );
  if (broken.length > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      "[AppLayout] Header nav items reference paths with no matching route:",
      broken.map((b) => ({ id: b.id, path: b.path })),
      "\nUpdate APP_ROUTES in src/config/app-routes.tsx or the nav config in src/config/navigation.ts.",
    );
  }
}

/** Pitch sits flush under the header, so that tab has no teal hairline. */
function headerSurface(pathname: string): string {
  // Pitch and project pages sit flush on the same light ground, with no teal hairline.
  if (
    pathname === "/pitch" || pathname.startsWith("/pitch/")
    || pathname.startsWith("/project/")
    || pathname === "/workspace" || pathname.startsWith("/workspace/")
  ) return "border-b-0 bg-[#F4F6F7]";
  return "border-b border-border bg-background/90 backdrop-blur-sm";
}

const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();

  

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Rotating placeholder for the top-bar search trigger.
  const SEARCH_PLACEHOLDERS = ["Search creators...", "Search events...", "Search spaces..."];
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % SEARCH_PLACEHOLDERS.length);
    }, 3000);
    return () => clearInterval(id);
  }, []);

  // Reset query when the palette closes so the next open starts clean.
  useEffect(() => {
    if (!searchOpen) setSearchQuery("");
  }, [searchOpen]);

  // Only run remote search after the user actually types something — avoids
  // dumping every studio/creator/listing into the palette by default.
  const trimmedQuery = searchQuery.trim();
  // PostgREST `.or(...)` filters break on commas, parens, colons, and quotes
  // because those are reserved separators in the filter grammar. Strip them
  // (and ilike wildcards) so a stray "," or "(" never silently kills the search.
  const safeQuery = trimmedQuery.replace(/[,():"'%*\\]/g, " ").replace(/\s+/g, " ").trim();
  const queryEnabled = searchOpen && safeQuery.length >= 2;


  // The Backer desk, pitch card, and payout page must not tick the old credit streak.
  // That streak can write a reward and sits beside the admin approval queue.
  const onDistributionDesk = /^\/(backer|pitch|collab)(\/|$)/.test(location.pathname);
  useRewardStreak(!onDistributionDesk);

  // Redeem a pending referral code stored at signup. Runs once per session
  // after the user is authenticated.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const code = localStorage.getItem("pending_referral_code");
        if (!code) return;
        // Clear immediately to prevent double-attempts
        localStorage.removeItem("pending_referral_code");
        const { data, error } = await (supabase as any).rpc("redeem_referral_code", { _code: code });
        if (cancelled) return;
        if (error) return;
        const result = data as { ok: boolean; reward?: number; error?: string };
        if (result?.ok && result.reward) {
          const { toast } = await import("sonner");
          toast.success(`Welcome! +${result.reward.toLocaleString()} $RHOZE from code ${code}`);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [user]);

  // First-login role gate: if the signed-in user hasn't picked Fan vs Creator
  // yet, send them to the role-select screen before they see the rest of the
  // app. Runs once per auth change. Skipped while already on the gate route
  // (and on /onboarding so the existing tour still works).
  useEffect(() => {
    if (!user) return;
    const path = location.pathname;
    if (
      path.startsWith("/welcome") ||
      path.startsWith("/onboarding")
    )
      return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("user_type, onboarding_completed_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const row = data as any;
      if (!row) return;
      if (!row.user_type) {
        navigate("/welcome", { replace: true });
        return;
      }
      if (!row.onboarding_completed_at) {
        navigate(onboardingRoute(row.user_type), { replace: true });
      }
    })();
    return () => { cancelled = true; };
  }, [user, location.pathname, navigate]);

  // Global navigation shortcuts (Alt+1..4 and "g d / p / c / f").
  // Active state in the dock / header / sidebar already syncs via
  // `useLocation` + `isNavItemActive`, so navigating is enough.
  useNavShortcuts();

  // Per-route scroll restoration: top on fresh PUSH, restore on POP
  // (back/forward), no-op on REPLACE so hash-only updates (Settings
  // sub-nav) don't jump the page.
  useScrollRestoration();

  // Keyboard shortcut — Cmd/Ctrl+K opens the search palette.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  // Query-driven search — only fires once the user has typed ≥2 characters.
  // Keeps the palette quiet by default (Pages only) and prevents an
  // ever-growing dump of every studio/creator/listing in the system.
  const { data: studios } = useQuery({
    queryKey: ["search-studios", safeQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("studios")
        .select("id, name, city, category")
        .eq("is_active", true)
        .eq("status", "approved")
        .or(`name.ilike.%${safeQuery}%,city.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%`)
        .limit(5);
      return data ?? [];
    },
    enabled: queryEnabled,
  });

  const { data: listings } = useQuery({
    queryKey: ["search-listings", safeQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("marketplace_listings")
        .select("id, title, category, description")
        .eq("is_active", true)
        .or(`title.ilike.%${safeQuery}%,category.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%`)
        .limit(5);
      return data ?? [];
    },
    enabled: queryEnabled,
  });

  const { data: profiles } = useQuery({
    queryKey: ["search-profiles", safeQuery],
    queryFn: async () => {
      // Match either display name OR @username so handles are findable.
      const q = safeQuery.replace(/^@/, "");
      const { data } = await supabase
        .from("profiles")
        .select("user_id, display_name, username")
        .eq("is_public", true)
        .or(`display_name.ilike.%${q}%,username.ilike.%${q}%`)
        .limit(5);
      return data ?? [];
    },
    enabled: queryEnabled,
  });

  const { data: coins } = useQuery({
    queryKey: ["search-coins", safeQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("coin_launches")
        .select("id, ticker, name, mint_address")
        .neq("status", "cancelled")
        .or(`ticker.ilike.%${safeQuery}%,name.ilike.%${safeQuery}%,mint_address.ilike.%${safeQuery}%`)
        .limit(5);
      return data ?? [];
    },
    enabled: queryEnabled,
  });

  const { data: events } = useQuery({
    queryKey: ["search-events", safeQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("events")
        .select("id, title, venue_name, starts_at")
        .eq("status", "published")
        .or(`title.ilike.%${safeQuery}%,venue_name.ilike.%${safeQuery}%`)
        .limit(5);
      return data ?? [];
    },
    enabled: queryEnabled,
  });

  // Header avatar
  const { data: myProfile } = useQuery({
    queryKey: ["my-profile-header", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, username")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user,
  });

  const initials = myProfile?.display_name
    ? myProfile.display_name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)
    : user?.email?.charAt(0).toUpperCase() ?? "?";

  const goTo = useCallback((path: string) => {
    setSearchOpen(false);
    // Defer navigation a tick so the CommandDialog can close cleanly first.
    // Without this, same-route + search-param-only changes (e.g. /discover?view=spaces -> /discover?view=offerings)
    // can be swallowed while the dialog teardown is still running.
    setTimeout(() => navigate(path), 0);
  }, [navigate]);

  return (
    <SidebarProvider defaultOpen={false}>
      <CelebrationProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <PaymentTestModeBanner />
          <header className={cn(
            "sticky top-0 z-30 flex h-14 items-center justify-between px-4 md:px-6 gap-4",
            headerSurface(location.pathname),
          )}>
            <div className="flex items-center gap-3 shrink-0">
              <SidebarTrigger className="h-11 w-11 shrink-0 md:h-8 md:w-8" />
              {/* Persistent top-nav links — visible on desktop for guests + signed-in.
                  Uses shared `isNavItemActive` helper so deep links like
                  /drop-rooms/:id stay highlighted (and any new matchPaths in
                  navigation.ts are picked up automatically). */}
              <nav className="hidden lg:flex items-center gap-1">
                {HEADER_NAV.map((item) => {
                  const label = HEADER_LABELS[item.id] ?? item.label;
                  // Use NavLink so React Router manages aria-current="page",
                  // but combine with our shared resolver so legacy matchPaths
                  // (e.g. /droprooms → Drops) also activate.
                  const shared = resolveNavLink(item, location.pathname);
                  return (
                    <NavLink
                      key={item.id}
                      to={shared.to}
                      end={shared.to === "/"}
                      className={({ isActive }) => {
                        const active = isActive || shared.isActive;
                        return cn(
                          "px-3 py-1.5 rounded-lg text-sm font-body font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          active
                            ? // Active styles win over hover/focus by repeating
                              // bg + text in hover/focus variants.
                              "bg-muted text-foreground hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:text-foreground focus-visible:bg-muted/60",
                        );
                      }}
                    >
                      {label}
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            {/* Search trigger — compact, left-aligned next to sidebar trigger. */}
            <div className="hidden md:flex flex-1 justify-start">
              <div className="relative w-full max-w-xs">
                <button
                  onClick={() => setSearchOpen(true)}
                  className="w-full h-9 rounded-full bg-card border border-border text-sm font-body text-muted-foreground text-left hover:bg-muted/50 transition-colors flex items-center pr-3 pl-4"
                >
                  <span
                    key={placeholderIdx}
                    className="truncate animate-in fade-in duration-300"
                  >
                    {SEARCH_PLACEHOLDERS[placeholderIdx]}
                  </span>
                  <kbd className="ml-auto text-[10px] bg-muted px-1.5 py-0.5 rounded tabular-nums text-muted-foreground">⌘K</kbd>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Mobile search trigger — desktop has the inline search bar */}
              <button
                onClick={() => setSearchOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-muted/50 md:hidden"
                aria-label="Search"
              >
                <Search className="h-4 w-4 text-muted-foreground" />
              </button>

              <Link to="/pitch/new" className="inline-flex h-9 items-center rounded-full bg-foreground px-3 text-xs font-medium text-background">
                Start a Pitch
              </Link>
              <InboxNavButton />
              {user && <NotificationsBell />}
              {user && <WalletButton />}



              {/* Profile dropdown — top-right */}
              {user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="group inline-flex items-center gap-1 rounded-full pl-0.5 pr-1.5 py-0.5 hover:bg-muted/40 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="Account menu"
                    >
                      <span className="block h-8 w-8 rounded-full overflow-hidden border border-border ring-0 group-hover:ring-2 group-hover:ring-white/60 transition-all">
                        <Avatar className="h-full w-full">
                          <AvatarImage src={myProfile?.avatar_url ?? undefined} />
                          <AvatarFallback className="text-[10px] font-semibold bg-muted text-muted-foreground font-body">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                      </span>
                      <ChevronDown className="h-3 w-3 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <div className="px-2 py-1.5">
                      <p className="text-sm font-medium truncate">{myProfile?.display_name || myProfile?.username || user.email?.split("@")[0]}</p>
                      <p className="text-xs text-muted-foreground truncate">{myProfile?.username ? `@${myProfile.username}` : user.email}</p>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to={`/profiles/${user.id}`} className="cursor-pointer">
                        <User className="mr-2 h-4 w-4" />
                        Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/messages" className="cursor-pointer">
                        <Workflow className="mr-2 h-4 w-4" />
                        Messages
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/my-projects" className="cursor-pointer">
                        <FolderKanban className="mr-2 h-4 w-4" />
                        Releases
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/credits" className="cursor-pointer">
                        <Coins className="mr-2 h-4 w-4" />
                        Pass
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/settings" className="cursor-pointer">
                        <SettingsIcon className="mr-2 h-4 w-4" />
                        Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={(e) => { e.preventDefault(); toggleTheme(); }}
                      className="cursor-pointer"
                    >
                      {theme === "dark" ? (
                        <Sun className="mr-2 h-4 w-4" />
                      ) : (
                        <Moon className="mr-2 h-4 w-4" />
                      )}
                      Switch appearance
                      <span className="ml-auto text-[10px] text-muted-foreground capitalize">
                        {theme === "dark" ? "Light" : "Dark"}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />

                    <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive focus:text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {!user && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate("/auth")}
                    className="text-xs font-body text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5 cursor-pointer"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </header>
          <main className="min-w-0 flex-1 overflow-x-clip p-4 pb-28 md:p-8 md:pb-12">
            <Outlet />
            <LegalLinks />
          </main>

        </div>
        <MobileBottomNav />
      </div>


      {/* Command palette search */}
      {/* Command palette search — Pages always visible; studios/listings/creators
          only surface once the user has typed (>=2 chars). */}
      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen} shouldFilter={false}>
        <CommandInput
          placeholder="Search handles, $tickers, contract addresses, spaces..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <CommandList>
          <CommandEmpty>
            {queryEnabled ? "No results found." : "Type to search the network."}
          </CommandEmpty>
          <CommandGroup heading="Pages">
            {PAGES.filter((page) => {
              if (!trimmedQuery) return true;
              const q = trimmedQuery.toLowerCase();
              return (
                page.name.toLowerCase().includes(q) ||
                page.path.toLowerCase().includes(q) ||
                (page.keywords ?? []).some((k) => k.toLowerCase().includes(q))
              );
            }).map((page) => {
              const shortcut = NAV_SHORTCUTS.find((s) => s.path === page.path);
              return (
                <CommandItem key={page.path} value={`${page.name} ${page.path} ${(page.keywords ?? []).join(" ")}`} onSelect={() => goTo(page.path)}>
                  <page.icon className="mr-2 h-4 w-4 text-muted-foreground" />
                  {page.name}
                  {shortcut && (
                    <span className="ml-auto flex items-center gap-1">
                      <kbd className="text-[10px] bg-muted px-1.5 py-0.5 rounded tabular-nums text-muted-foreground">
                        {formatChord(shortcut.chord)}
                      </kbd>
                      <kbd className="text-[10px] bg-muted px-1.5 py-0.5 rounded tabular-nums text-muted-foreground">
                        {formatLeader(shortcut.leaderKey)}
                      </kbd>
                    </span>
                  )}
                </CommandItem>
              );
            })}
          </CommandGroup>
          {queryEnabled && studios && studios.length > 0 && (
            <CommandGroup heading="Spaces">
              {studios.map((s) => (
                <CommandItem key={s.id} onSelect={() => goTo(`/studios/${s.id}`)}>
                  <Building2 className="mr-2 h-4 w-4 text-muted-foreground" />
                  {s.name}
                  {s.city && <span className="ml-auto text-xs text-muted-foreground">{s.city}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {queryEnabled && listings && listings.length > 0 && (
            <CommandGroup heading="Marketplace">
              {listings.map((l) => (
                <CommandItem key={l.id} onSelect={() => goTo(`/creators/${l.id}`)}>
                  <ShoppingBag className="mr-2 h-4 w-4 text-muted-foreground" />
                  {l.title}
                  <span className="ml-auto text-xs text-muted-foreground capitalize">{l.category}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {queryEnabled && profiles && profiles.length > 0 && (
            <CommandGroup heading="Creators">
              {profiles.map((p: any) => (
                <CommandItem
                  key={p.user_id}
                  value={`${p.display_name ?? ""} @${p.username ?? ""} ${p.user_id}`}
                  onSelect={() => goTo(`/profiles/${p.user_id}`)}
                >
                  <User className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>{p.display_name || (p.username ? `@${p.username}` : "Untitled")}</span>
                  {p.username && p.display_name && (
                    <span className="ml-2 text-xs text-muted-foreground">@{p.username}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {queryEnabled && coins && coins.length > 0 && (
            <CommandGroup heading="Coins">
              {coins.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`$${c.ticker} ${c.name ?? ""} ${c.mint_address ?? ""}`}
                  onSelect={() => goTo(`/coin/${c.mint_address || c.ticker}`)}
                >
                  <Coins className="mr-2 h-4 w-4 text-emerald-500" />
                  <span className="tabular-nums">${c.ticker}</span>
                  <span className="ml-2 text-xs text-muted-foreground truncate">{c.name}</span>
                  {c.mint_address && (
                    <span className="ml-auto text-[10px] tabular-nums text-muted-foreground/70 truncate max-w-[140px]">
                      {c.mint_address.slice(0, 4)}…{c.mint_address.slice(-6)}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {queryEnabled && events && events.length > 0 && (
            <CommandGroup heading="Events">
              {events.map((e: any) => (
                <CommandItem
                  key={e.id}
                  value={`${e.title} ${e.venue_name ?? ""}`}
                  onSelect={() => goTo(`/spaces/events/${e.id}`)}
                >
                  <Calendar className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span className="truncate">{e.title}</span>
                  {e.venue_name && (
                    <span className="ml-auto text-xs text-muted-foreground truncate max-w-[120px]">{e.venue_name}</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
      
      {/* v9.9: RoomsBottomNav retired — sidebar is the only primary nav. */}
      {user && <RoomsBottomNav /> && false}
      </CelebrationProvider>
    </SidebarProvider>
  );
};

export default AppLayout;
