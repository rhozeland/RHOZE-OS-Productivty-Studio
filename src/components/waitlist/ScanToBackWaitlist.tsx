/**
 * First-visit waitlist, except on a scan-to-back link.
 * The pledge sheet has to stay reachable when someone scans the pitch QR.
 */
import WaitlistWelcomeDialog from "@/components/waitlist/WaitlistWelcomeDialog";
import { skipWaitlistWelcome } from "@/lib/waitlist";

const ScanToBackWaitlist = () => {
  if (skipWaitlistWelcome(window.location.search)) return null;
  return <WaitlistWelcomeDialog />;
};

export default ScanToBackWaitlist;
