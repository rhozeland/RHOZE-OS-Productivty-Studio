import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV, isPrimaryNavActive } from "@/config/primary-nav";

// Same five destinations as the left sidebar, in the same order.
const MobileBottomNav = () => {
  const { pathname, search } = useLocation();

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 flex h-16 items-center justify-around border-t border-border bg-[#F4F6F7]/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary"
    >
      {PRIMARY_NAV.map((t) => {
        const active = isPrimaryNavActive(t.id, pathname, search);
        const Icon = t.icon;
        return (
          <Link
            key={t.id}
            to={t.path}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 h-full px-0.5 text-[10px] font-medium transition-colors",
              active ? "text-[#231F20]" : "text-muted-foreground hover:text-[#231F20]",
            )}
            aria-current={active ? "page" : undefined}
          >
            <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", active && "bg-[#FAE704]")}>
              <Icon className={cn("h-4 w-4", active ? "text-[#231F20]" : "text-muted-foreground")} strokeWidth={active ? 2.4 : 2} />
            </span>
            <span className="max-w-full truncate">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
