/**
 * Back this opens a pledge sheet. The amount is CAD, the agreement is built
 * from what backers get, and the checkbox is required. No payment is taken.
 */
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { agreementText, type PitchOffer } from "@/lib/pitch-intake";
import { recordPledge } from "@/lib/pitch-pledges";

interface PledgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  title: string;
  offer: PitchOffer;
  onRecorded?: () => void;
}

const PledgeSheet = ({ open, onOpenChange, projectId, title, offer, onRecorded }: PledgeSheetProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"saved" | "demo" | null>(null);
  const [error, setError] = useState("");

  const amountCad = Number(amount.replace(/,/g, ""));
  const amountOk = Number.isFinite(amountCad) && amountCad > 0;
  const summary = useMemo(
    () => (amountOk ? agreementText(title, amountCad, offer) : "Enter an amount in CAD to see the agreement."),
    [amountCad, amountOk, offer, title],
  );

  const close = (next: boolean) => {
    if (!next) {
      setAmount("");
      setAgreed(false);
      setResult(null);
      setError("");
    }
    onOpenChange(next);
  };

  const submit = async () => {
    setError("");
    if (!user) {
      setError("Sign in to record a pledge.");
      return;
    }
    if (!amountOk) {
      setError("Enter an amount in CAD.");
      return;
    }
    if (!agreed) {
      setError("Check I agree to record the pledge.");
      return;
    }
    setBusy(true);
    try {
      const mode = await recordPledge(projectId, user.id, amountCad);
      setResult(mode);
      onRecorded?.();
      await queryClient.invalidateQueries({ queryKey: ["pitch-raised", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["pitch-room", "artists"] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent side="bottom" className="mx-auto max-h-[90vh] max-w-lg overflow-y-auto rounded-t-3xl">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">Back this</SheetTitle>
          <SheetDescription>
            Pledge toward {title || "this pitch"} in Canadian dollars. RhozeOS does not take a payment here.
          </SheetDescription>
        </SheetHeader>

        {result ? (
          <div className="mt-6 space-y-4" role="status">
            <p className="rounded-2xl bg-muted px-4 py-4 text-sm">
              {result === "saved"
                ? "Pledge recorded. No payment was taken."
                : "Pledge recorded (demo)"}
            </p>
            <Button type="button" className="w-full rounded-full" onClick={() => close(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Amount in CAD</span>
              <Input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="100"
                className="h-12 rounded-2xl text-lg tabular-nums"
              />
            </label>
            <div className="rounded-2xl bg-muted px-4 py-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Agreement</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{summary}</p>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={agreed} onCheckedChange={(value) => setAgreed(value === true)} className="mt-0.5" />
              <span>I agree</span>
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full rounded-full" disabled={busy || !amountOk || !agreed}>
              {busy ? "Recording..." : "Record pledge"}
            </Button>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default PledgeSheet;
