/** Season 2 stays unreachable while the flag is off. */
import { Navigate } from "react-router-dom";
import { SEASON2_ENABLED } from "@/lib/feature-flags";

export default function CommunityRedirect() {
  if (!SEASON2_ENABLED) return <Navigate to="/home" replace />;
  return <Navigate to="/home" replace />;
}
