import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { RhozelandConnectedCard } from "@/components/handoff/RhozelandConnectedCard";

function ProfileSpinner() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

function ProfilePreview() {
  return (
    <div className="mx-auto max-w-xl space-y-4 py-8">
      <h1 className="font-display text-3xl">Profile preview</h1>
      <RhozelandConnectedCard forceDemo />
    </div>
  );
}

function profilePath(userId: string, demo: boolean) {
  if (!demo) return `/profiles/${userId}`;
  return `/profiles/${userId}?demo=1`;
}

/**
 * `/profile` resolves to the current user's profile page.
 * Guests get bounced to /auth so the dock's "Profile" pillar always means
 * "your profile" — not a generic profiles index.
 */
export const ProfileRedirect = () => {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const demo = params.get("demo") === "1";
  if (loading) return <ProfileSpinner />;
  if (!user && demo) return <ProfilePreview />;
  if (!user) return <Navigate to="/auth" replace />;
  return <Navigate to={profilePath(user.id, demo)} replace />;
};
