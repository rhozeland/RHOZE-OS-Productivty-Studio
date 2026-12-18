import { Compass, FolderKanban, Gem, Home, Rss, type LucideIcon } from "lucide-react";

/**
 * The five left-rail destinations, in order.
 *
 * Home        → /home          the Toronto project OS
 * Discover    → /pitch         Pitch in Flow Mode (swipe deck, grid on the same page)
 * Directory   → /directory     public directory. /backer is the same page
 * Workspace   → /workspace     project workspace (the Projects inbox)
 * Feed        → /feed          the works feed (Flow Mode)
 */
export type PrimaryNavId = "home" | "discover" | "directory" | "workspace" | "feed";

export interface PrimaryNavItem {
  id: PrimaryNavId;
  label: string;
  icon: LucideIcon;
  path: string;
}

export const PRIMARY_NAV: readonly PrimaryNavItem[] = [
  { id: "home", label: "Home", icon: Home, path: "/home" },
  { id: "discover", label: "Discover", icon: Compass, path: "/pitch" },
  { id: "directory", label: "Directory", icon: Gem, path: "/directory" },
  { id: "workspace", label: "Workspace", icon: FolderKanban, path: "/workspace" },
  { id: "feed", label: "Feed", icon: Rss, path: "/feed" },
];

const under = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

/** Which rail item is current. Detail routes stay with their parent. */
export const isPrimaryNavActive = (
  id: PrimaryNavId,
  pathname: string,
  search = "",
): boolean => {
  if (id === "home") return under(pathname, "/home");
  if (id === "discover") return under(pathname, "/pitch");
  if (id === "directory") return under(pathname, "/directory") || pathname === "/backer";
  if (id === "feed") return under(pathname, "/feed");
  const tab = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("tab");
  return (
    under(pathname, "/workspace")
    || under(pathname, "/projects")
    || (pathname === "/messages" && tab === "projects")
  );
};
