/**
 * Level app bar from the prototype. Phone keeps the menu button.
 * Rhoze uses the product mark, not the multicolour cube.
 */
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { PRODUCT_NAME } from "@/lib/product-name";

export function RzNav({ signedIn, account = false }: { signedIn: boolean; account?: boolean }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const waitlistHref = location.pathname === "/home" ? "#waitlist" : "/home#waitlist";
  const accountHref = signedIn ? "/settings" : "/auth";
  const accountLabel = signedIn ? "Account" : "Sign in";

  return (
    <>
      <header className="nav-app">
        <div className="wrap">
          <Link className="brand" to="/home" aria-label="Rhoze home">
            <img src="/rz/rhoze-mark.png" alt="" />
            <span>{PRODUCT_NAME}</span>
          </Link>
          <div className="right">
            {!account && <a className="txt" href={location.pathname === "/home" ? "#demo" : "/home#demo"}>How it works</a>}
            <Link className="txt" to="/pitch?view=grid">Projects</Link>
            <Link className="txt" to={accountHref} aria-current={account ? "page" : undefined}>{accountLabel}</Link>
            {!signedIn && !account && <a className="btn btn-ink btn-sm nav-join" href={waitlistHref}>Join waitlist</a>}
            {signedIn && account && <Link className="btn btn-outline btn-sm" to="/home">Home</Link>}
            <button className="menu-btn" type="button" aria-label="Menu" aria-controls="mmenu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h16M4 16h16" /></svg>
            </button>
          </div>
        </div>
      </header>
      <div className={`mmenu${open ? " open" : ""}`} id="mmenu">
        <a href={location.pathname === "/home" ? "#demo" : "/home#demo"} onClick={() => setOpen(false)}>How it works</a>
        <Link to="/pitch?view=grid" onClick={() => setOpen(false)}>Projects</Link>
        <Link to={accountHref} onClick={() => setOpen(false)}>{accountLabel}</Link>
      </div>
    </>
  );
}
