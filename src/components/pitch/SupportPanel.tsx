/**
 * Supporter Support sheet. Five states from the cohort design.
 * Follow stays free. Back this opens the pledge sheet in states 1 and 2.
 */
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supportPanelState, supportShowsBackThis, type WalletPhase } from "@/lib/support-panel";

type SupportPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasCoin: boolean;
  wallet: WalletPhase;
  holdsCoin: boolean;
  following: boolean;
  errorReason?: string;
  onFollow: () => void;
  onBack: () => void;
  onConnect: () => void;
  onSwitchWallet: () => void;
};

const SupportPanel = ({
  open,
  onOpenChange,
  hasCoin,
  wallet,
  holdsCoin,
  following,
  errorReason,
  onFollow,
  onBack,
  onConnect,
  onSwitchWallet,
}: SupportPanelProps) => {
  const state = supportPanelState({ hasCoin, wallet, holdsCoin });
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[90vh] max-w-lg overflow-y-auto rounded-t-3xl">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">
            {state === 4 ? "You're a holder" : state === 5 ? "Couldn't connect" : state === 3 ? "Almost there" : "Support"}
          </SheetTitle>
          <SheetDescription>
            {state === 1 && "Follow for free, or back the project in Canadian dollars. Holding the coin is optional."}
            {state === 2 && "No coin option here: this creator didn't add one."}
            {state === 3 && "This wallet doesn't hold the coin yet."}
            {state === 4 && "Holder updates are unlocked for you."}
            {state === 5 && (errorReason || "The wallet request was cancelled, the network was wrong, or the wallet app was not found.")}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-3">
          {supportShowsBackThis(state) && (
            <Button type="button" className="w-full rounded-full" onClick={onBack}>Back this</Button>
          )}
          <Button type="button" variant="outline" className="w-full rounded-full" onClick={onFollow}>
            {following ? "Following" : "Follow and like"}
          </Button>
          {state === 1 && (
            <>
              <Button type="button" variant="outline" className="w-full rounded-full" onClick={onConnect}>Connect wallet</Button>
              <p className="text-sm text-muted-foreground">
                Hold the project coin only if you want holder updates. Its price can go up or down, so only spend what you're comfortable with.
              </p>
            </>
          )}
          {state === 2 && <p className="text-sm text-muted-foreground">Share the pitch. There is no coin to hold.</p>}
          {state === 3 && (
            <Button type="button" variant="outline" className="w-full rounded-full" onClick={onSwitchWallet}>Switch wallet</Button>
          )}
          {state === 4 && (
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li>Holder-only updates</li>
              <li>Stems and project files</li>
              <li>A say in feedback on unreleased work</li>
            </ul>
          )}
          {state === 5 && (
            <>
              <Button type="button" className="w-full rounded-full" onClick={onConnect}>Try again</Button>
              <Button type="button" variant="outline" className="w-full rounded-full" onClick={onSwitchWallet}>Use another wallet</Button>
              <p className="text-sm text-muted-foreground">You can still follow for free while you sort out your wallet.</p>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default SupportPanel;
