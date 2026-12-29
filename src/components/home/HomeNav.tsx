/**
 * Signed-out homepage bar. Text labels only: Projects, Sign in, Join waitlist.
 * Signed-in visitors keep the four-item app navigation instead.
 */
import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/lib/product-name";

export function HomeNav({ signedIn }: { signedIn: boolean }) {
  if (signedIn) return null;
  return (
    <header className="sticky top-0 z-30 bg-[#F4F6F7]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-3 px-5 sm:px-8">
        <Link to="/home" className="text-lg font-medium tracking-tight text-[#231F20]">{PRODUCT_NAME}</Link>
        <nav aria-label="Homepage" className="flex items-center gap-1 sm:gap-2">
          <Link to="/pitch?view=grid" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#231F20] sm:px-3">Projects</Link>
          <Link to="/auth" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-[#231F20] sm:px-3">Sign in</Link>
          <a href="#waitlist" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-3 text-sm font-medium text-white sm:px-4">Join waitlist</a>
        </nav>
      </div>
    </header>
  );
}
