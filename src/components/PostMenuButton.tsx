/**
 * Create entry. Feed posts and announcements are out of this menu.
 * The default action starts a pitch. Listing intent still opens a listing.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAuthGate } from "@/components/AuthGateDialog";
import CreateListingDialog from "@/components/marketplace/CreateListingDialog";
import { todayGradient } from "@/lib/rhoze-gradients";

interface PostMenuButtonProps {
  trigger?: ReactNode;
  intent?: "post" | "listing";
}

const PostMenuButton = ({ trigger, intent = "post" }: PostMenuButtonProps = {}) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { requireAuth } = useAuthGate();
  const [createListingOpen, setCreateListingOpen] = useState(false);

  const openListing = () => {
    if (requireAuth("post")) setCreateListingOpen(true);
  };

  // Old post links now start a pitch.
  useEffect(() => {
    if (intent === "listing" || searchParams.get("post") !== "1") return;
    const next = new URLSearchParams(searchParams);
    next.delete("post");
    setSearchParams(next, { replace: true });
    navigate("/pitch/new", { replace: true });
  }, [intent, navigate, searchParams, setSearchParams]);

  if (intent === "listing") {
    return (
      <>
        {trigger ? (
          <span onClick={openListing} className="contents">{trigger}</span>
        ) : (
          <button
            type="button"
            onClick={openListing}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
            style={{ backgroundImage: `linear-gradient(120deg, hsl(${todayGradient().stops[0]}), hsl(${todayGradient().stops[1]}))` }}
            aria-label="Post a listing"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Post</span>
          </button>
        )}
        <CreateListingDialog open={createListingOpen} onOpenChange={setCreateListingOpen} />
      </>
    );
  }

  const start = () => navigate("/pitch/new");
  if (trigger) return <span onClick={start} className="contents">{trigger}</span>;
  return (
    <button type="button" onClick={start} aria-label="Start a Pitch" title="Start a Pitch" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
      <Plus className="h-5 w-5" aria-hidden="true" />
    </button>
  );
};

export default PostMenuButton;
