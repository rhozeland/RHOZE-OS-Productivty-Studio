/**
 * Level app bar from the prototype. Phone keeps the menu button.
 * Rhoze uses the product mark, not the multicolour cube.
 */
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { PRODUCT_NAME } from "@/lib/product-name";

export function RzNav({ signedIn, account = false }: { signedIn: boolean; account?: boolean }) {
  const [open, setOpen] = useState(false);
  const links = navLinks(signedIn, account, useLocation().pathname);
  return (
    <>
      <header className="nav-app">
        <div className="wrap">
          <Link className="brand" to="/home" aria-label="Rhoze home">
            {/* Ink mark on the light bar. The light mark is for dark grounds. */}
            <img src="/rz/rhozeland-mark-mono.png" alt="" />
            <span>{PRODUCT_NAME}</span>
          </Link>
          <NavActions links={links} open={open} onMenu={() => setOpen((v) => !v)} />
        </div>
      </header>
      <PhoneMenu links={links} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function navLinks(signedIn: boolean, account: boolean, pathname: string) {
  return {
    demo: pathname === "/home" ? "#demo" : "/home#demo",
    waitlist: pathname === "/home" ? "#waitlist" : "/home#waitlist",
    accountHref: signedIn ? "/settings" : "/auth",
    accountLabel: signedIn ? "Account" : "Sign in",
    showJoin: !signedIn && !account,
    showHome: signedIn && account,
    showDemo: !account,
    account,
  };
}

type NavLinks = ReturnType<typeof navLinks>;

function NavActions({ links, open, onMenu }: { links: NavLinks; open: boolean; onMenu: () => void }) {
  return (
    <div className="right">
      <div className="nav-pill">
        {links.showDemo && <a className="txt" href={links.demo}>How it works</a>}
        <Link className="txt" to="/pitch?view=grid">Projects</Link>
        <Link className="txt" to={links.accountHref} aria-current={links.account ? "page" : undefined}>{links.accountLabel}</Link>
      </div>
      {links.showJoin && <a className="btn btn-ink btn-sm nav-join" href={links.waitlist}>Join waitlist</a>}
      {links.showHome && <Link className="btn btn-outline btn-sm" to="/home">Home</Link>}
      <button className="menu-btn" type="button" aria-label="Menu" aria-controls="mmenu" aria-expanded={open} onClick={onMenu}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h16M4 16h16" /></svg>
      </button>
    </div>
  );
}

function PhoneMenu({ links, open, onClose }: { links: NavLinks; open: boolean; onClose: () => void }) {
  return (
    <div className={`mmenu${open ? " open" : ""}`} id="mmenu">
      <a href={links.demo} onClick={onClose}>How it works</a>
      <Link to="/pitch?view=grid" onClick={onClose}>Projects</Link>
      <Link to={links.accountHref} onClick={onClose}>{links.accountLabel}</Link>
    </div>
  );
}
