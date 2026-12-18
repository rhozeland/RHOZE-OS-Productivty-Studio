import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  COLLAB_CATEGORIES,
  collabListingInsert,
  type CollabCategoryKey,
  type CollabIntent,
} from "@/lib/collab-market";

interface CollabPostDialogProps {
  open: boolean;
  userId: string;
  onOpenChange: (open: boolean) => void;
}

const CollabPostDialog = ({ open, userId, onOpenChange }: CollabPostDialogProps) => {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<CollabCategoryKey>("creative");
  const [intent, setIntent] = useState<CollabIntent>("offering");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [priceText, setPriceText] = useState("");
  const [currency, setCurrency] = useState<"CAD" | "USD">("CAD");
  const [exchange, setExchange] = useState("");
  const [formError, setFormError] = useState("");

  const reset = () => {
    setCategory("creative");
    setIntent("offering");
    setTitle("");
    setSummary("");
    setPriceText("");
    setCurrency("CAD");
    setExchange("");
    setFormError("");
  };

  const post = useMutation({
    mutationFn: async () => {
      const price = priceText.trim() === "" ? null : Number(priceText);
      const draft = collabListingInsert({
        userId,
        category,
        intent,
        title,
        summary,
        price,
        currency,
        exchange,
      });
      if (draft.ok === false) throw new Error(draft.error);
      const { error } = await supabase.from("marketplace_listings").insert(draft.row);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Listing posted");
      void queryClient.invalidateQueries({ queryKey: ["collab-market"] });
      onOpenChange(false);
      reset();
    },
    onError: (error: Error) => {
      const raw = error.message || "";
      setFormError(/row-level|jwt|permission|violates|schema cache/i.test(raw) ? "The listing couldn’t post. Sign in and try again." : raw || "The listing couldn’t post.");
    },
  });

  const hint = COLLAB_CATEGORIES.find((item) => item.key === category)?.hint;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="collab-dialog max-h-[88vh] overflow-y-auto border-[#231F20]/10 bg-white text-[#231F20] sm:max-w-lg sm:rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium text-[#231F20]">Post a listing</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setFormError("");
            post.mutate();
          }}
        >
          <fieldset>
            <legend className="text-sm font-medium text-[#231F20]">Category</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {COLLAB_CATEGORIES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="collab-pill"
                  aria-pressed={category === item.key}
                  onClick={() => setCategory(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {hint && <p className="mt-2 text-sm text-[#3a3637]">{hint}</p>}
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium text-[#231F20]">This post is</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="collab-pill" aria-pressed={intent === "offering"} onClick={() => setIntent("offering")}>
                An offer
              </button>
              <button type="button" className="collab-pill" aria-pressed={intent === "looking"} onClick={() => setIntent("looking")}>
                Looking for
              </button>
            </div>
          </fieldset>

          <label className="block text-sm font-medium text-[#231F20]">
            Title
            <input
              className="collab-field mt-1.5"
              value={title}
              maxLength={120}
              required
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Mix engineer for a four-song EP"
            />
          </label>

          <label className="block text-sm font-medium text-[#231F20]">
            Scope
            <textarea
              className="collab-field mt-1.5 min-h-28"
              value={summary}
              maxLength={800}
              required
              onChange={(event) => setSummary(event.target.value)}
              placeholder="What the work is, who it’s for, and what done looks like."
            />
          </label>

          <div className="grid grid-cols-[1fr_auto] gap-2">
            <label className="block text-sm font-medium text-[#231F20]">
              Budget
              <input
                className="collab-field mt-1.5"
                inputMode="decimal"
                value={priceText}
                onChange={(event) => setPriceText(event.target.value)}
                placeholder="Optional"
              />
            </label>
            <div className="self-end flex gap-2 pb-0.5">
              {(["CAD", "USD"] as const).map((code) => (
                <button key={code} type="button" className="collab-pill" aria-pressed={currency === code} onClick={() => setCurrency(code)}>
                  {code}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium text-[#231F20]">
            Exchange terms
            <input
              className="collab-field mt-1.5"
              value={exchange}
              maxLength={160}
              onChange={(event) => setExchange(event.target.value)}
              placeholder="Rev share, trade, or day rate"
            />
          </label>

          {formError && <p className="text-sm font-medium text-[#231F20]" role="alert">{formError}</p>}

          <button type="submit" className="collab-submit" disabled={post.isPending}>
            {post.isPending ? "Posting…" : "Post listing"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CollabPostDialog;
