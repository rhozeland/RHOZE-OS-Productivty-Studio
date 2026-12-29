/**
 * Signed-out bar for the homepage and public pitch pages.
 * The Rhozeland mark sits beside the word Rhoze. Signed-in visitors keep the app navigation.
 */
import { Link, useLocation } from "react-router-dom";
import { PRODUCT_NAME } from "@/lib/product-name";

export function HomeNav({ signedIn }: { signedIn: boolean }) {
  const location = useLocation();
  if (signedIn) return null;
  // Pitch pages have no waitlist form, so Join waitlist returns to the homepage form.
  const waitlistHref = location.pathname === "/home" ? "#waitlist" : "/home#waitlist";
  return (
    <header className="sticky top-0 z-30 bg-[#F4F6F7]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-3 px-5 sm:px-8">
        <Link to="/home" className="flex items-center gap-2.5 text-[#231F20]">
          <img src="/home/rhoze-mark.png" alt="" className="h-9 w-9 rounded-[10px] object-cover" />
          <span className="text-lg font-medium tracking-tight">{PRODUCT_NAME}</span>
        </Link>
        <nav aria-label="Homepage" className="flex items-center gap-1 sm:gap-2">
          <Link to="/pitch?view=grid" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#231F20] sm:px-3">Projects</Link>
          <Link to="/auth" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#231F20] sm:px-3">Sign in</Link>
          <a href={waitlistHref} data-liquid-glass="off" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-3 text-sm font-medium text-white sm:px-4">Join waitlist</a>
        </nav>
      </div>
    </header>
  );
}
