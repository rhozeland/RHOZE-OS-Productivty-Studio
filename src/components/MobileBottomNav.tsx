import { Link, useLocation } from "react-router-dom";
import { Home, Play, FolderKanban, Coins, Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Home", icon: Home, path: "/home" },
  { label: "Flow", icon: Play, path: "/flow" },
  { label: "Projects", icon: FolderKanban, path: "/projects" },
  { label: "Backer", icon: Coins, path: "/backer" },
  { label: "Calendar", icon: Calendar, path: "/calendar" },
];

/** Phone bar. Five stops, each at least 44px tall, no sideways scroll. */
const MobileBottomNav = () => {
  const { pathname } = useLocation();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch justify-around border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      aria-label="Primary"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.path || pathname.startsWith(tab.path + "/");
        const Icon = tab.icon;
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={cn(
              "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium",
              active ? "text-primary" : "text-muted-foreground",
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
            <span className="truncate">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
