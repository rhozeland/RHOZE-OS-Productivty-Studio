import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Heart, Layers, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { spring } from "@/lib/motion";
import {
  hasJoinedWaitlist,
  hasSeenWaitlistReminder,
  hasSeenWaitlistWelcome,
  hideWaitlistPill,
  rememberWaitlistReminder,
  rememberWaitlistWelcome,
  saveWaitlist,
  WAITLIST_EVENT_LINE,
  WAITLIST_REMINDER_DELAY_MS,
  WAITLIST_SUCCESS_NOTE,
  type WaitStatus,
} from "@/lib/waitlist";
import rhozelandLogo from "@/assets/rhozeland-logo.png";

const FEATURES = [
  {
    icon: Lightbulb,
    title: "Pitch your idea",
    copy: "Share the story, the goal, and what backers receive.",
    color: "bg-[#FCE7F3]",
  },
  {
    icon: Heart,
    title: "Back an artist",
    copy: "Backing means you pay in Canadian dollars to help the artist make the work. You get the reward on the pitch.",
    color: "bg-[#E0F2FE]",
  },
  {
    icon: Layers,
    title: "Stay close to the process",
    copy: "Follow updates and progress from idea to finished work.",
    color: "bg-[#EDE9FE]",
  },
];

type WaitlistFormProps = {
  idPrefix: string;
  children?: ReactNode;
  dismissLabel: string;
  doneLabel: string;
  onJoined: () => void;
  onDismiss: () => void;
};

const WaitlistForm = ({
  idPrefix,
  children,
  dismissLabel,
  doneLabel,
  onJoined,
  onDismiss,
}: WaitlistFormProps) => {
  const reduceMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<WaitStatus>("idle");
  const [note, setNote] = useState("");
  const [joinedEmail, setJoinedEmail] = useState("");
  const busy = status === "busy";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("busy");
    setNote("");
    const result = await saveWaitlist(email);
    setStatus(result.status);
    setNote(result.note);
    if (result.status === "done") {
      setJoinedEmail(email.trim().toLowerCase());
      onJoined();
    }
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {status === "done" ? (
        <motion.div
          key="joined"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="text-center"
          role="status"
        >
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-mint/25">
            <Check className="h-5 w-5 text-foreground" aria-hidden />
          </span>
          <h2 className="mt-3 text-2xl font-medium">You’re on the list.</h2>
          <p className="mt-2 text-sm font-light text-muted-foreground">
            {WAITLIST_SUCCESS_NOTE} We saved {joinedEmail}.
          </p>
          <Button className="mt-5 min-h-11 w-full rounded-full" onClick={onDismiss}>
            {doneLabel} <ArrowRight aria-hidden />
          </Button>
        </motion.div>
      ) : (
        <motion.div
          key="form"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={spring}
        >
          {children}
          <form className="mt-4" onSubmit={submit} noValidate>
            <label htmlFor={`${idPrefix}-email`} className="sr-only">Email address</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${idPrefix}-email`}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@email.com"
                value={email}
                disabled={busy}
                required
                aria-invalid={status === "error"}
                aria-describedby={note ? `${idPrefix}-note` : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (status === "error") {
                    setStatus("idle");
                    setNote("");
                  }
                }}
                className="h-12 rounded-full border-border/80 bg-background/80 px-4"
              />
              <Button type="submit" size="lg" disabled={busy} className="h-12 shrink-0 rounded-full px-5">
                {busy ? "Joining…" : "Join the waitlist"}
                {!busy && <ArrowRight aria-hidden />}
              </Button>
            </div>
            {note && (
              <p id={`${idPrefix}-note`} role="alert" className="mt-2 text-sm font-light text-destructive">
                {note}
              </p>
            )}
          </form>
          <Button variant="ghost" className="mt-2 min-h-11 w-full rounded-full" onClick={onDismiss}>
            {dismissLabel}
          </Button>
          <p className="text-center text-[11px] font-light text-muted-foreground">
            No spam. Just meaningful RhozeOS updates.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const WaitlistWelcomeDialog = () => {
  const { loading } = useAuth();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    if (!loading && !hasSeenWaitlistWelcome()) setOpen(true);
  }, [loading]);

  // A quiet reminder after 15 seconds of real browsing: never while the welcome
  // is still open, never to someone who already joined, and once per browser.
  const browsing = !loading && !open;
  useEffect(() => {
    if (!browsing || joined || hasJoinedWaitlist() || hasSeenWaitlistReminder()) return;
    // Home already has the waitlist card, so the reminder popup would be a second prompt.
    if (hideWaitlistPill(window.location.pathname)) return;
    const id = window.setTimeout(() => setReminderOpen(true), WAITLIST_REMINDER_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [browsing, joined]);

  const changeOpen = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) rememberWaitlistWelcome(joined ? "joined" : "dismissed");
  };

  const changeReminderOpen = (nextOpen: boolean) => {
    setReminderOpen(nextOpen);
    if (!nextOpen) rememberWaitlistReminder();
  };

  const markJoined = () => {
    setJoined(true);
    rememberWaitlistWelcome("joined");
  };

  if (loading) return null;

  // One waitlist prompt at a time: no pill while a dialog is open, and none on Home where the card already sits.
  const showPill = !joined && !hasJoinedWaitlist() && !open && !reminderOpen && !hideWaitlistPill(window.location.pathname);

  return (
    <>
      {showPill && <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-[calc(6.75rem+env(safe-area-inset-bottom))] right-4 z-[85] rounded-full border border-glass-border bg-background/90 px-4 py-2 text-xs font-body text-foreground shadow-sm backdrop-blur-xl transition-colors hover:bg-secondary cursor-pointer md:bottom-24"
      >
        Join the list
      </button>}
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent
          overlayClassName="z-[90] bg-brand-ink/25 backdrop-blur-sm"
          className="surface-card z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[560px] gap-0 overflow-y-auto rounded-3xl border-glass-border bg-background/90 p-0 shadow-2xl [&>button]:right-5 [&>button]:top-5 [&>button]:flex [&>button]:h-9 [&>button]:w-9 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-background/70 [&>button]:text-foreground [&>button]:opacity-80"
        >
          <div className="relative h-28 overflow-hidden bg-secondary/70">
            <div aria-hidden className="absolute -left-8 -top-16 h-44 w-44 rounded-full bg-[#F9A8D4]/28 blur-3xl" />
            <div aria-hidden className="absolute left-1/3 top-4 h-32 w-32 rounded-full bg-[#EDE9FE]/50 blur-3xl" />
            <div aria-hidden className="absolute -bottom-20 right-0 h-48 w-48 rounded-full bg-[#BAE6FD]/35 blur-3xl" />
            <div className="relative flex h-full items-end p-6 sm:px-8">
              <div className="flex items-center gap-3 rounded-full border border-glass-border bg-background/70 py-2 pl-2 pr-4 backdrop-blur-xl">
                <img src={rhozelandLogo} alt="" className="h-9 w-9 object-contain" />
                <div>
                  <p className="text-sm font-medium leading-none">RhozeOS</p>
                  <p className="mt-1 text-[11px] font-light leading-none text-muted-foreground">by Rhozeland</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <DialogHeader className="text-left">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                A creative network for Toronto + the GTA
              </p>
              <DialogTitle className="mt-3 max-w-md text-3xl font-medium leading-[1.05] tracking-[-0.035em] sm:text-4xl">
                Good ideas grow with people behind them.
              </DialogTitle>
              <DialogDescription className="mt-3 max-w-lg text-sm font-light leading-relaxed text-muted-foreground sm:text-base">
                Fans and brands back artists in Canadian dollars. Backing means you pay to help the artist make the work, and you get the reward listed on the pitch.
              </DialogDescription>
            </DialogHeader>

            <ul className="mt-6 grid gap-2" aria-label="What you can do on RhozeOS">
              {FEATURES.map((feature, index) => (
                <motion.li
                  key={feature.title}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...spring, delay: 0.08 + index * 0.05 }}
                  className="flex items-center gap-3 rounded-2xl bg-secondary/45 p-3"
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${feature.color}`}>
                    <feature.icon className="h-4 w-4 text-foreground" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-sm font-medium">{feature.title}</h2>
                    <p className="mt-0.5 text-xs font-light leading-relaxed text-muted-foreground">{feature.copy}</p>
                  </div>
                </motion.li>
              ))}
            </ul>

            <div className="mt-6 border-t border-border/80 pt-5">
              <WaitlistForm
                idPrefix="waitlist-welcome"
                dismissLabel="Explore first"
                doneLabel="Explore RhozeOS"
                onJoined={markJoined}
                onDismiss={() => changeOpen(false)}
              >
                <h2 className="text-lg font-medium">Be first to hear what’s next.</h2>
                <p className="mt-1 text-sm font-light leading-relaxed text-muted-foreground">
                  {WAITLIST_EVENT_LINE}
                </p>
              </WaitlistForm>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reminderOpen} onOpenChange={changeReminderOpen}>
        <DialogContent
          overlayClassName="z-[90] bg-brand-ink/25 backdrop-blur-sm"
          className="surface-card z-[100] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[420px] gap-0 overflow-y-auto rounded-3xl border-glass-border bg-background/90 p-0 shadow-2xl [&>button]:right-4 [&>button]:top-4 [&>button]:flex [&>button]:h-8 [&>button]:w-8 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-background/70 [&>button]:text-foreground [&>button]:opacity-80"
        >
          <div className="relative h-16 overflow-hidden bg-secondary/70">
            <div aria-hidden className="absolute -left-6 -top-10 h-28 w-28 rounded-full bg-[#F9A8D4]/28 blur-3xl" />
            <div aria-hidden className="absolute left-1/2 top-0 h-20 w-20 rounded-full bg-[#EDE9FE]/50 blur-3xl" />
            <div aria-hidden className="absolute -bottom-12 right-0 h-32 w-32 rounded-full bg-[#BAE6FD]/35 blur-3xl" />
            <div className="relative flex h-full items-center px-5">
              <div className="flex items-center gap-2.5 rounded-full border border-glass-border bg-background/70 py-1.5 pl-1.5 pr-3.5 backdrop-blur-xl">
                <img src={rhozelandLogo} alt="" className="h-7 w-7 object-contain" />
                <div>
                  <p className="text-xs font-medium leading-none">RhozeOS</p>
                  <p className="mt-0.5 text-[10px] font-light leading-none text-muted-foreground">by Rhozeland</p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <DialogHeader className="text-left">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                RhozeOS waitlist
              </p>
              <DialogTitle className="mt-2 text-2xl font-medium leading-[1.1] tracking-[-0.03em]">
                Still looking around?
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">
                {WAITLIST_EVENT_LINE}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-5 border-t border-border/80 pt-4">
              <WaitlistForm
                idPrefix="waitlist-reminder"
                dismissLabel="Maybe later"
                doneLabel="Explore RhozeOS"
                onJoined={markJoined}
                onDismiss={() => changeReminderOpen(false)}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default WaitlistWelcomeDialog;
