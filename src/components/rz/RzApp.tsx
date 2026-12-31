/**
 * Shared Rhoze shell. Paper, ink and the prototype tokens wrap every public page
 * so Home, Projects, Cozal and sign-in feel like one product.
 */
import { useEffect, useState, type ReactNode } from "react";
import "@/styles/rz-app.css";

export function RzApp({ children, padSticky = false }: { children: ReactNode; padSticky?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Scroll reveal: fade in once the block is 12% into view.
    const nodes = document.querySelectorAll(".rz-app .r");
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    nodes.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, [children]);

  return (
    <div className={`rz-app${padSticky ? " sticky-pad" : ""}${scrolled ? " scrolled" : ""}`}>
      {children}
    </div>
  );
}
