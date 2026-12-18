/**
 * Collab room. A board of real marketplace listings: jobs, brand work,
 * partners, creative projects, and open calls.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import BackerShell from "@/components/backer/BackerShell";
import { BackerNotice, isBusy, plainError } from "@/components/backer/BackerStates";
import { useAuthGate } from "@/components/AuthGateDialog";
import CollabCard from "@/components/collab/CollabCard";
import CollabPostDialog from "@/components/collab/CollabPostDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { loadCollabBoard } from "@/lib/collab-board-load";
import { COLLAB_CATEGORIES, type CollabCardModel, type CollabCategoryKey } from "@/lib/collab-market";

const FILTERS: { key: "all" | CollabCategoryKey; label: string }[] = [
  { key: "all", label: "All" },
  ...COLLAB_CATEGORIES.map((category) => ({ key: category.key, label: category.label })),
];

function isCategory(value: string | null): value is CollabCategoryKey {
  return COLLAB_CATEGORIES.some((category) => category.key === value);
}

const CollabMarketPage = () => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const [params, setParams] = useSearchParams();
  const [postOpen, setPostOpen] = useState(false);
  const [responding, setResponding] = useState<CollabCardModel | null>(null);
  const [message, setMessage] = useState("");
  const requested = params.get("cat");
  const category = isCategory(requested) ? requested : null;

  useEffect(() => {
    document.title = "Collab · Rhozeland";
  }, []);

  const board = useQuery({
    queryKey: ["collab-market"],
    queryFn: loadCollabBoard,
    retry: 1,
  });

  const respond = useMutation({
    mutationFn: async () => {
      if (!user || !responding) throw new Error("Sign in to respond.");
      const text = message.replace(/\s+/g, " ").trim();
      if (text.length < 2) throw new Error("Write a short note.");
      if (text.length > 500) throw new Error("Keep the note under 500 characters.");
      const { error } = await supabase.from("listing_inquiries").insert({
        listing_id: responding.id,
        sender_id: user.id,
        receiver_id: responding.userId,
        message: text,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Sent. They can reply from their inbox.");
      setResponding(null);
      setMessage("");
    },
    onError: (error: Error) => {
      const raw = error.message || "";
      toast.error(/row-level|jwt|permission|violates/i.test(raw) ? "The note couldn’t send. Sign in and try again." : raw || "The note couldn’t send.");
    },
  });

  const cards = board.data?.cards ?? [];
  const visible = category ? cards.filter((card) => card.category === category) : cards;
  const counts = new Map<string, number>([["all", cards.length]]);
  for (const card of cards) counts.set(card.category, (counts.get(card.category) ?? 0) + 1);
  const activeLabel = FILTERS.find((filter) => filter.key === (category ?? "all"))?.label ?? "All";
  const signedOutGap = !user && cards.length === 0 && board.data?.rpcMissing === true;

  const setCategory = (next: "all" | CollabCategoryKey) => {
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "all") out.delete("cat");
      else out.set("cat", next);
      return out;
    }, { replace: true });
  };

  const openPost = () => {
    if (!requireAuth("Sign in to post a listing.")) return;
    setPostOpen(true);
  };

  const openRespond = (card: CollabCardModel) => {
    if (!requireAuth("Sign in to respond.")) return;
    if (user?.id === card.userId) return;
    setMessage("");
    setResponding(card);
  };

  return (
    <BackerShell wide>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Open for collaboration</p>
          <h1 className="mt-2 font-display text-4xl text-foreground">Collab</h1>
          <p className="mt-3 max-w-2xl text-base font-light leading-relaxed text-foreground/80">
            Jobs, brand work, business partners, creative projects, and open calls posted by people on Rhozeland.
          </p>
        </div>
        <button type="button" className="collab-post" onClick={openPost}>Post a listing</button>
      </div>

      <div role="group" aria-label="Collaboration categories" className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const on = (category ?? "all") === filter.key;
          const count = counts.get(filter.key) ?? 0;
          return (
            <button
              key={filter.key}
              type="button"
              className="collab-pill"
              aria-pressed={on}
              onClick={() => setCategory(filter.key)}
            >
              {filter.label}
              <span className="collab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {isBusy(board) && !board.data && (
        <div className="mt-6">
          <ul className="rz-room-grid collab-stage" aria-label="Loading listings">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <li key={item}><div className="collab-card collab-skeleton" /></li>
            ))}
          </ul>
        </div>
      )}

      {board.isError && !board.isFetching && !board.data && (
        <BackerNotice
          className="mt-6"
          message={plainError(board.error, "Listings couldn’t load.")}
          onRetry={() => { void board.refetch(); }}
          retrying={board.isFetching}
        />
      )}

      {board.data && cards.length === 0 && (
        <div className="collab-card collab-empty mt-6">
          <h2 className="font-display text-3xl text-[#231F20]">No listings yet</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#3a3637]">
            {signedOutGap
              ? "Sign in to load the board. If it’s still empty, nobody has posted a collaboration yet."
              : "Jobs, brand collaborations, partners, creative work, and open calls show up here once people post them."}
          </p>
          <button type="button" className="collab-submit mt-5" onClick={openPost}>Post a listing</button>
        </div>
      )}

      {board.data && cards.length > 0 && visible.length === 0 && (
        <div className="collab-card collab-empty mt-6">
          <h2 className="font-display text-3xl text-[#231F20]">No {activeLabel} listings yet</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#3a3637]">This category is empty. The other filters still have what’s been posted.</p>
          <button type="button" className="collab-submit mt-5" onClick={() => setCategory("all")}>Show all</button>
        </div>
      )}

      {visible.length > 0 && (
        <div className="mt-6">
          <ul className="rz-room-grid collab-stage" aria-label={`${visible.length} ${activeLabel} listings`}>
            {visible.map((card) => (
              <li key={card.id}>
                <CollabCard card={card} own={user?.id === card.userId} onRespond={openRespond} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {user && <CollabPostDialog open={postOpen} userId={user.id} onOpenChange={setPostOpen} />}

      <Dialog open={!!responding} onOpenChange={(open) => { if (!open) { setResponding(null); setMessage(""); } }}>
        <DialogContent className="border-[#231F20]/10 bg-white text-[#231F20] sm:rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-medium text-[#231F20]">
              Respond{responding ? ` · ${responding.title}` : ""}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              respond.mutate();
            }}
          >
            <label className="block text-sm font-medium text-[#231F20]">
              Note
              <textarea
                className="collab-field mt-1.5 min-h-28"
                value={message}
                maxLength={500}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Say what you can do, or what you’d like to trade."
              />
            </label>
            <button type="submit" className="collab-submit" disabled={respond.isPending}>
              {respond.isPending ? "Sending…" : "Send"}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </BackerShell>
  );
};

export default CollabMarketPage;
