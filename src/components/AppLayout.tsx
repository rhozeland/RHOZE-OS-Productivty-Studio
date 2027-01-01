import { needsRoleChoice, onboardingRoute } from "@/lib/account-onboarding";
import { CommandSearch } from "@/components/search/CommandSearch";
import { HomeNav } from "@/components/home/HomeNav";
import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link, NavLink, useLocation } from "react-router-dom";
import { Outlet } from "react-router-dom";
import AppSidebar from "@/components/AppSidebar";
import { StartPitchButton } from "@/components/pitch/StartPitchButton";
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
import { APP_ROUTE_PATHS } from "@/config/app-routes";
import { CelebrationProvider } from "@/components/hud/CelebrationProvider";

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

/** Floating glass bar on every page. The canvas shows through around it. */

const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  // Home always uses the prototype bar, signed in or out, so the action dock cannot cover How it works.
  const publicHome = location.pathname === "/home";
  const guestPitch = !user && isGuestPitchPath(location.pathname);
  // Account uses the prototype bar, so the old dock stays off.
  const accountPage = location.pathname === "/settings" || location.pathname === "/account/rewards" || location.pathname === "/handoff";
  const guestPublic = publicHome || guestPitch || accountPage;

  

  const [searchOpen, setSearchOpen] = useState(false);
  // Rotating placeholder for the top-bar search trigger.
  // Match what people can actually find: creators, pitches, and projects.
  const SEARCH_PLACEHOLDERS = ["Search creators...", "Search pitches...", "Search projects..."];
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % SEARCH_PLACEHOLDERS.length);
    }, 3000);
    return () => clearInterval(id);
  }, []);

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
          toast.success(`Welcome! +${result.reward.toLocaleString()} Rhoze points from code ${code}`);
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
        .select("user_type, onboarding_completed_at, created_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const row = data as { user_type: string | null; onboarding_completed_at: string | null; created_at: string | null } | null;
      if (!row) return;
      // Remember the page they were opening, including ?back=1, so the role screen can return them.
      const next = `${location.pathname}${location.search}`;
      const back = next.startsWith("/") ? `?redirect=${encodeURIComponent(next)}` : "";
      if (needsRoleChoice(row.user_type, row.created_at)) {
        navigate(`/welcome${back}`, { replace: true });
        return;
      }
      if (row.user_type && !row.onboarding_completed_at) {
        navigate(`${onboardingRoute(row.user_type)}${back}`, { replace: true });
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
        {!guestPublic && <AppSidebar />}
        <div className="flex-1 flex flex-col min-w-0">
          <PaymentTestModeBanner />
          {guestPitch && <HomeNav signedIn={false} />}
          {!guestPublic && <header className="sticky top-3 z-30 mx-3 mb-2 flex items-center justify-between gap-2 md:mx-5 md:gap-4">
            <div className="rhoze-glass-dock flex h-12 min-w-0 items-center gap-1 rounded-full pl-1 pr-1.5 md:h-14 md:w-[min(28rem,42vw)] md:pr-3">
              <SidebarTrigger className="h-10 w-10 shrink-0 rounded-full md:h-11 md:w-11" />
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
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden h-10 min-w-0 flex-1 items-center rounded-full px-3 text-left text-sm font-body text-muted-foreground transition-colors hover:bg-white/40 md:flex"
            >
              <span key={placeholderIdx} className="truncate animate-in fade-in duration-300">
                {SEARCH_PLACEHOLDERS[placeholderIdx]}
              </span>
              <kbd className="ml-auto rounded bg-white/50 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">⌘K</kbd>
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/50 md:hidden"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>
            </div>

            <div className="rhoze-glass-dock flex h-12 shrink-0 items-center gap-0 rounded-full px-1 md:h-14 md:gap-2 md:px-2.5">

              <StartPitchButton iconOnly />
              <InboxNavButton />
              {user && <NotificationsBell />}
              {user && <div className="hidden md:block"><WalletButton /></div>}



              {/* Profile dropdown — top-right */}
              {user && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="group inline-flex h-11 shrink-0 items-center gap-1 rounded-full pl-0.5 pr-1.5 py-0.5 hover:bg-muted/40 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                    className="h-11 shrink-0 whitespace-nowrap rounded-full px-2 text-xs font-body text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </header>}
          {/* Lift page text above the fixed mesh canvas. Plain headings otherwise sit behind it. */}
          <main className={publicHome || guestPitch ? "relative z-10 min-w-0 flex-1 overflow-x-clip" : "relative z-10 min-w-0 flex-1 overflow-x-clip p-4 pb-36 md:p-8 md:pb-12"}>
            <Outlet />
          </main>

        </div>
        {!guestPublic && <MobileBottomNav />}
      </div>


      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} onGo={goTo} />

      {/* v9.9: RoomsBottomNav retired — sidebar is the only primary nav. */}
      {user && <RoomsBottomNav /> && false}
      </CelebrationProvider>
    </SidebarProvider>
  );
};

/** Signed-out visitors on the projects list or a pitch see the homepage bar. */
function isGuestPitchPath(pathname: string) {
  if (pathname === "/pitch") return true;
  if (!pathname.startsWith("/pitch/")) return false;
  if (pathname === "/pitch/new" || pathname.startsWith("/pitch/pledges")) return false;
  return !pathname.endsWith("/studio");
}

export default AppLayout;
