import { Link, useLocation, useNavigate } from "react-router-dom";

import { cn } from "@/lib/utils";
import {
  LogIn,
  UserPlus,
  Plus,
  Flame,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminCheck } from "@/hooks/useAdminCheck";
import { useCreatorXP } from "@/hooks/useCreatorXP";
import { useInboxUnread } from "@/hooks/useInboxUnread";
import { resolveNavLink } from "@/hooks/useNavLink";
import { PRIMARY_NAV, isPrimaryNavActive, type PrimaryNavId } from "@/config/primary-nav";
import { Sidebar, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import rhozelandLogo from "@/assets/rhozeland-logo.png";

type NavSpec = {
  id?: PrimaryNavId;
  icon: LucideIcon;
  label: string;
  description: string;
  path: string;
  badgeKey?: string;
};

// Home, Discover, Directory, Workspace, Feed.
// Discover is Pitch in Flow Mode. Workspace is the person's project grid.
const PRIMARY_ITEMS: NavSpec[] = PRIMARY_NAV.map((item) => ({
  ...item,
  description: "",
}));

const dockTooltipClass =
  "rounded-full border border-white/80 bg-white/92 px-3 py-1 text-xs font-medium text-[#231F20] shadow-[0_10px_22px_-10px_rgba(35,31,32,0.35)]";

const AppSidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useAdminCheck();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const { data: xp } = useCreatorXP();
  const navItems = PRIMARY_ITEMS;

  const { data: inboxUnread = 0 } = useInboxUnread();
  const badgeCounts: Record<string, number> = {
    inbox_unread: inboxUnread,
  };

  const handleNavClick = () => {
    if (isMobile) setOpenMobile(false);
  };

  const personalItems: NavSpec[] = user && isAdmin
    ? [{ icon: ShieldCheck, label: "Admin", description: "Platform moderation", path: "/admin" }]
    : [];

  const renderNavItem = (item: NavSpec) => {
    const resolved = resolveNavLink({ path: item.path }, location.pathname);
    const active = item.id
      ? isPrimaryNavActive(item.id, location.pathname, location.search)
      : resolved.isActive;
    const badge = item.badgeKey ? badgeCounts[item.badgeKey] ?? 0 : 0;

    const link = (
      <Link
        to={item.path}
        aria-label={item.label}
        title={item.label}
        aria-current={active ? "page" : undefined}
        onClick={handleNavClick}
        className={cn(
          "group/item relative flex items-center rounded-full text-sm font-medium text-[#231F20] transition-colors duration-200",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F20]/25",
          collapsed ? "h-11 w-11 justify-center" : "h-11 w-full justify-start gap-3 px-3",
          active ? "opacity-100" : "opacity-75 hover:bg-white/55 hover:opacity-100",
        )}
      >
        {active && (
          <motion.span
            layoutId="rhoze-nav-lens-desktop"
            aria-hidden
            className="rhoze-nav-lens rhoze-gradient pointer-events-none absolute inset-0 z-0 rounded-full"
            transition={{ type: "spring", stiffness: 460, damping: 36, mass: 0.75 }}
          />
        )}
        <item.icon
          className="relative z-10 h-[18px] w-[18px] shrink-0 text-[#231F20]"
        />
        {!collapsed && (
          <span className="relative z-10 flex min-w-0 flex-1 items-center justify-between gap-2">
            <span className="truncate">{item.label}</span>
            {badge > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground">
                {badge}
              </span>
            )}
          </span>
        )}
      </Link>
    );

    return (
      <Tooltip key={item.path + item.label}>
        <TooltipTrigger asChild>{link}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={14} hidden={!collapsed} className={dockTooltipClass}>
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  };

  const level = xp?.level ?? 1;
  const title = xp?.title ?? "Newcomer";
  const progressPct = xp?.progressPct ?? 0;
  const totalXP = xp?.totalXP ?? 0;
  const nextLevelXP = xp?.nextLevelXP ?? 20;
  const streak = xp?.streak ?? 0;

  return (
    <Sidebar collapsible="icon" presentation="dock">
      <div className={cn("flex flex-col gap-2", collapsed ? "items-center px-1.5" : "px-3")}>
        <Link
          to="/home"
          aria-label="RhozeOS home"
          onClick={handleNavClick}
          className={cn(
            "flex items-center rounded-full transition-opacity hover:opacity-80",
            collapsed ? "h-11 w-11 justify-center" : "gap-2.5 px-1 py-1",
          )}
        >
          <img src={rhozelandLogo} alt="" className="h-8 w-8 shrink-0 object-contain" />
          {!collapsed && (
            <span className="flex flex-col leading-none">
              <span className="font-body text-lg font-bold tracking-tight text-[#231F20]">Rhoze</span>
              <span className="text-[9px] uppercase tracking-[0.22em] text-[#231F20]/55">by Rhozeland</span>
            </span>
          )}
        </Link>

        {!collapsed && (
          <Link
            to="/pitch/new"
            aria-label="Start a Pitch"
            title="Start a Pitch"
            onClick={handleNavClick}
            className="flex h-10 w-full items-center justify-start gap-2 rounded-full bg-[#231F20] px-3 text-sm font-medium text-white shadow-[0_8px_16px_-8px_rgba(35,31,32,0.45)] transition-transform hover:-translate-y-px"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Start a Pitch</span>
          </Link>
        )}

        <nav aria-label="Primary" className={cn("flex flex-col gap-1", collapsed ? "items-center" : "w-full")}>
          {navItems.map(renderNavItem)}
          {personalItems.map(renderNavItem)}
        </nav>

        {user && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                to="/credits"
                onClick={handleNavClick}
                aria-label={streak > 0 ? `${title}, ${streak} day streak` : title}
                title={streak > 0 ? `${streak} day streak` : title}
                className={cn(
                  "flex items-center rounded-full transition-colors hover:bg-white/75",
                  collapsed ? "h-11 w-11 justify-center" : "w-full gap-2 px-2 py-2",
                )}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#231F20] shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_4px_10px_-4px_rgba(35,31,32,0.28)]">
                  <span className="text-[10px] font-bold">{level}</span>
                </div>

                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#231F20]/80">
                        {title}
                      </span>
                      <span className="text-[9px] font-medium tabular-nums text-[#231F20]/55">
                        {totalXP}/{nextLevelXP}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={nextLevelXP}
                      aria-valuenow={totalXP}
                      className="relative mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/80"
                    >
                      <motion.div
                        key={progressPct}
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPct}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className="rhoze-gradient h-full rounded-full"
                      />
                    </div>
                  </div>
                )}

                {!collapsed && streak > 0 && (
                  <div className="flex shrink-0 items-center gap-1 rounded-full border border-[hsl(var(--orange)/0.3)] bg-[hsl(var(--orange)/0.12)] px-1.5 py-0.5">
                    <Flame className="h-3 w-3" style={{ color: "hsl(var(--orange))" }} />
                    <span className="text-[10px] font-bold tabular-nums" style={{ color: "hsl(var(--orange))" }}>
                      {streak}d
                    </span>
                  </div>
                )}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={14} hidden={!collapsed} className={dockTooltipClass}>
              {streak > 0 ? `${streak} day streak` : title}
            </TooltipContent>
          </Tooltip>
        )}

        {!user && !collapsed && (
          <div className="flex w-full flex-col gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Sign In"
                  title="Sign In"
                  onClick={() => navigate("/auth")}
                  className={cn(
                    "flex items-center rounded-full text-sm font-medium text-[#231F20]/75 transition-all hover:bg-white/75 hover:text-[#231F20]",
                    collapsed ? "h-11 w-11 justify-center" : "h-11 w-full justify-start gap-3 px-3",
                  )}
                >
                  <LogIn className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span>Sign In</span>}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={14} hidden={!collapsed} className={dockTooltipClass}>
                Sign In
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Sign Up Free"
                  title="Sign Up Free"
                  onClick={() => navigate("/auth")}
                  className={cn(
                    "flex items-center rounded-full bg-[#231F20] text-sm font-medium text-white transition-opacity hover:opacity-90",
                    collapsed ? "h-11 w-11 justify-center" : "h-11 w-full justify-start gap-3 px-3",
                  )}
                >
                  <UserPlus className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span>Sign Up Free</span>}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={14} hidden={!collapsed} className={dockTooltipClass}>
                Sign Up Free
              </TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </Sidebar>
  );
};

export default AppSidebar;
