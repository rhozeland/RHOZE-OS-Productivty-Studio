/**
 * First-visit waitlist, except on a scan-to-back link or a direct pitch page.
 * The pledge sheet has to stay reachable when someone scans the pitch QR.
 */
import { useLocation } from "react-router-dom";
import WaitlistWelcomeDialog from "@/components/waitlist/WaitlistWelcomeDialog";
import { skipWaitlistWelcome } from "@/lib/waitlist";

const ScanToBackWaitlist = () => {
  const location = useLocation();
  if (skipWaitlistWelcome(location.search, location.pathname)) return null;
  return <WaitlistWelcomeDialog />;
};

export default ScanToBackWaitlist;
