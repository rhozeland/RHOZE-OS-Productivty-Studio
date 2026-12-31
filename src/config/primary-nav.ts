import { FolderKanban, Heart, Home, User, type LucideIcon } from "lucide-react";

/**
 * Four plainly named destinations.
 * Home, Projects, Backed, Account.
 * Feed, Directory, Workspace, and Marketplace stay off this list.
 */
export type PrimaryNavId = "home" | "projects" | "backed" | "account";

export interface PrimaryNavItem {
  id: PrimaryNavId;
  label: string;
  icon: LucideIcon;
  path: string;
}

export const PRIMARY_NAV: readonly PrimaryNavItem[] = [
  { id: "home", label: "Home", icon: Home, path: "/home" },
  { id: "projects", label: "Projects", icon: FolderKanban, path: "/pitch?view=grid" },
  { id: "backed", label: "Backed", icon: Heart, path: "/pitch/pledges" },
  { id: "account", label: "Account", icon: User, path: "/settings" },
];

const under = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

/** Which rail item is current. A backed-projects page is not the project list. */
export const isPrimaryNavActive = (
  id: PrimaryNavId,
  pathname: string,
  search = "",
): boolean => {
  void search;
  if (id === "home") return under(pathname, "/home");
  if (id === "backed") return under(pathname, "/pitch/pledges");
  if (id === "account") return under(pathname, "/settings") || under(pathname, "/profile") || pathname === "/auth";
  if (pathname.startsWith("/pitch/pledges")) return false;
  return under(pathname, "/pitch") || under(pathname, "/project");
};
