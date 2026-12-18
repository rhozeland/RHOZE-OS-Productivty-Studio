import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV, isPrimaryNavActive } from "@/config/primary-nav";

// Same five destinations as the left capsule, in the same order.
const MobileBottomNav = () => {
  const { pathname, search } = useLocation();

  return (
    <nav
      className="rhoze-glass-dock fixed inset-x-3 z-40 flex h-[4.25rem] items-end justify-around rounded-full px-1.5 pb-1.5 pt-1 md:hidden"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      aria-label="Primary"
    >
      {PRIMARY_NAV.map((t) => {
        const active = isPrimaryNavActive(t.id, pathname, search);
        const Icon = t.icon;
        return (
          <Link
            key={t.id}
            to={t.path}
            aria-label={t.label}
            title={t.label}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
              active ? "text-[#231F20]" : "text-[#231F20]/70 hover:text-[#231F20]",
            )}
            aria-current={active ? "page" : undefined}
          >
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-transform",
                active && "bg-[#FAE704] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_6px_14px_-4px_rgba(35,31,32,0.22)]",
              )}
            >
              <Icon className="h-4 w-4 text-[#231F20]" strokeWidth={active ? 2.4 : 2} />
            </span>
            <span className="max-w-full truncate">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

export default MobileBottomNav;
