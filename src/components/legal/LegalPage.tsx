/**
 * Shared frame for the plain-language legal pages.
 * The operator line is the same on every page.
 */
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PRODUCT_NAME } from "@/lib/product-name";

export const OPERATOR = "Rhozeland Manifesto Design Inc., Toronto, Ontario";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl pb-6">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">{PRODUCT_NAME}</p>
      <h1 className="mt-2 font-display text-4xl">{title}</h1>
      <div className="mt-6 space-y-8 text-sm leading-relaxed">{children}</div>
      <p className="mt-10 text-sm text-muted-foreground">Operated by {OPERATOR}.</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Questions go to <a className="underline underline-offset-4" href="mailto:support@rhozeland.com">support@rhozeland.com</a>.
      </p>
      <div className="mt-6 text-muted-foreground">
        <LegalLinks />
      </div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-2xl">{title}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}
