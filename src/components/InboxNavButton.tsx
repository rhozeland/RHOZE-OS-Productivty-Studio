import { Link, useLocation } from "react-router-dom";
import { Inbox } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useInboxUnread } from "@/hooks/useInboxUnread";

/** The page the Workspace sidebar used to open: Messages → Projects. */
export const INBOX_HREF = "/messages?tab=projects";

const InboxNavButton = () => {
  const { pathname } = useLocation();
  const { data: unread = 0 } = useInboxUnread();
  const active = pathname === "/messages" || pathname.startsWith("/messages/");
  const label = unread > 0 ? `Inbox, ${unread} unread` : "Inbox";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to={INBOX_HREF}
          aria-label={label}
          title="Inbox"
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground transition-opacity hover:bg-muted/50",
            unread === 0 && !active && "opacity-60 hover:opacity-100",
            active && "rhoze-gradient-soft text-[#231F20] opacity-100",
          )}
        >
          <Inbox className="h-5 w-5" />
          {unread > 0 && (
            <span
              className={cn(
                "absolute top-1 right-1 flex items-center justify-center rounded-full bg-primary text-primary-foreground",
                unread > 9 ? "h-4 min-w-4 px-1 text-[9px] font-bold" : "h-2 w-2",
              )}
            >
              {unread > 9 ? (unread > 99 ? "99+" : unread) : ""}
            </span>
          )}
        </Link>
      </TooltipTrigger>
      <TooltipContent>Inbox</TooltipContent>
    </Tooltip>
  );
};

export default InboxNavButton;
