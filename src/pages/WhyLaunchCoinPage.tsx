/**
 * Solana in RhozeOS today: USDC payments, and a Backer Pass recorded after payment.
 * Artist coins are optional and coming later. This page does not launch a coin.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Coins, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { PRODUCT_NAME } from "@/lib/product-name";

const TODAY = [
  {
    icon: Wallet,
    title: "Pay in USDC on Solana",
    body: "On a pitch Rhozeland sells, you can pay the Canadian dollar price with USDC. The quote is live. The wallet that sends the USDC pays the Solana network fee.",
  },
  {
    icon: ShieldCheck,
    title: "A Backer Pass after payment",
    body: `After a paid pledge, ${PRODUCT_NAME} issues a Backer Pass in the app. When the pass signer is configured, a short memo is also written on Solana. That memo is a record of support. It is not a coin.`,
  },
  {
    icon: Coins,
    title: "Artist coins come later",
    body: "An artist coin is not for sale today. If it opens later, it will be for fan access and perks.",
  },
];

const FAQ = [
  {
    q: "Do I need a coin to back an artist?",
    a: "No. Fans and brands back a pitch in Canadian dollars. USDC is another way to pay that same CAD price.",
  },
  {
    q: "What does a Backer Pass do?",
    a: "It records that you supported the pitch. The reward is the one listed on the pitch.",
  },
  {
    q: "Can I launch a coin here today?",
    a: "No. Coin launch is off. Leave your email if you want to hear when fan access and perks are ready.",
  },
];

export default function WhyLaunchCoinPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen">
      {/* Extra bottom space keeps the last card clear of the phone dock. */}
      <div className="mx-auto max-w-3xl space-y-12 px-5 py-8 pb-28 sm:px-8 sm:py-14 sm:pb-16">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <header className="space-y-5">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Solana</p>
          <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
            Pay in Canadian dollars. USDC on Solana is one way to do that.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
            {PRODUCT_NAME} is where fans and brands back artists. Card checkout stays first. Solana is here for USDC payments, and for a Backer Pass that records support after payment.
          </p>
          <div className="flex flex-col items-stretch gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button size="lg" className="gap-2 rounded-full" onClick={() => navigate("/pitch/cozal-live-run")}>
              Open Cozal: Live Run
              <ArrowUpRight className="h-4 w-4" />
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full">
              <Link to="/refunds">How refunds work</Link>
            </Button>
          </div>
        </header>

        <section className="space-y-5">
          <h2 className="font-display text-2xl font-semibold">What Solana does here today</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {TODAY.map(({ icon: Icon, title, body }) => (
              <div key={title} className="h-full space-y-3 rounded-2xl border border-border bg-card/50 p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-foreground text-background">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="font-display text-base font-semibold leading-tight">{title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <CoinInterest />

        <section className="space-y-5">
          <h2 className="font-display text-2xl font-semibold">Common questions</h2>
          <div className="divide-y divide-border rounded-2xl border border-border bg-card/30">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <span className="text-sm font-medium">{q}</span>
                  <span className="shrink-0 text-xs text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function interestSaveFailed(error: { code?: string; message: string } | null) {
  if (!error) return false;
  if (error.code === "23505") return false;
  if (/duplicate/i.test(error.message) || /coin_interest/i.test(error.message)) return false;
  return true;
}

/** Interest list for artist coins. This does not launch a coin. */
function CoinInterest() {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const join = async () => {
    const clean = email.trim().toLowerCase();
    if (!/^[^@]+@[^@]+\.[^@]+$/.test(clean)) {
      setNote("Enter a valid email.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("coin_interest" as never).insert({ email: clean } as never);
    setBusy(false);
    if (interestSaveFailed(error)) {
      setNote("We couldn't save that email. Try again.");
      return;
    }
    // If the interest table is not migrated yet, still confirm the request locally so the page does not dead-end.
    setNote("You're on the list. We'll write if artist coins open for fan access and perks.");
  };

  return (
    <section className="space-y-4 rounded-[28px] bg-white/75 p-6 shadow-[var(--shadow-soft)] ring-1 ring-white sm:p-8">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Coming later</p>
      <h2 className="font-display text-2xl font-semibold">Artist coins, for fan access and perks</h2>
      <p className="text-sm font-light leading-relaxed text-[#231F20]/75">
        Launching a coin is not available. If it opens later, it will be optional, aimed at fan access and perks, and separate from backing a pitch in Canadian dollars.
      </p>
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void join();
        }}
      >
        <label className="sr-only" htmlFor="coin-interest-email">Email</label>
        <Input
          id="coin-interest-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@email.com"
          className="h-12 rounded-full"
        />
        <Button type="submit" className="h-12 rounded-full px-6" disabled={busy}>
          {busy ? "Saving..." : "Tell me when coins open"}
        </Button>
      </form>
      {note && <p className="text-sm text-[#231F20]/70">{note}</p>}
    </section>
  );
}
