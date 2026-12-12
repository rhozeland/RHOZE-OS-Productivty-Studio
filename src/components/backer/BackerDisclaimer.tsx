/**
 * Always-visible Rhozeland Backer warning.
 * The desk moves test SOL only. It is not a sale and not a promise of profit.
 */
export const BACKER_DISCLAIMER = "Test network. No real funds. Not an investment.";

const BackerDisclaimer = () => (
  <p className="rz-desk-notice inline-flex w-fit max-w-full items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-2 text-xs text-foreground">
    <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
    {BACKER_DISCLAIMER}
  </p>
);

export default BackerDisclaimer;

