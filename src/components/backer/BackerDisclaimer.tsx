/**
 * Always-visible Rhozeland Backer warning.
 * The desk moves test SOL only. It is not a sale and not a promise of profit.
 */
export const BACKER_DISCLAIMER = "Test network. No real funds. Not an investment.";

const BackerDisclaimer = () => (
  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
    {BACKER_DISCLAIMER}
  </p>
);

export default BackerDisclaimer;

