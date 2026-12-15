/**
 * RhozeOS home, under the depth-dive. Part 2 of Rhozeland:
 * the live project OS for Toronto and the GTA.
 */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { spring } from "@/lib/motion";
import { supabase } from "@/integrations/supabase/client";
import { LOYALTY_COIN, SHOWCASE_PROJECTS, usd, type ShowcaseProject } from "@/lib/rhozeland-projects";

const HALO: Record<string, [string, string]> = {
  "solstalgia-mall": ["#F24CAE", "#7CD5F0"],
  "server-incognito": ["#7CD5F0", "#F78D11"],
  cozal: ["#7CD5F0", "#F24CAE"],
  ooak: ["#F78D11", "#FAE704"],
};

function halo(id: string) {
  const [a, b] = HALO[id] ?? ["#F24CAE", "#7CD5F0"];
  return `radial-gradient(circle at 18% 16%, ${a}, transparent 62%), radial-gradient(circle at 84% 84%, ${b}, transparent 58%)`;
}

const PINS = [
  // Rhozeland is the Toronto creative house. The pin does not call it a studio.
  { name: "Rhozeland", note: "Creative house, Part 1", x: "47%", y: "58%", href: "https://www.rhozeland.com", external: true },
  { name: "Server Incognito", note: "Vector Festival", x: "34%", y: "50%", href: "/project/server-incognito", external: false },
  { name: "Cozal", note: "Toronto", x: "56%", y: "46%", href: "/project/cozal", external: false },
  { name: "Ooak", note: "Toronto", x: "44%", y: "68%", href: "/project/ooak", external: false },
  { name: "Solstalgia Mall", note: "Produced here", x: "63%", y: "62%", href: "/project/solstalgia-mall", external: false },
];

const Ways = [
  {
    kicker: "01",
    title: "Pitch the idea",
    copy: "A creator or a brand opens the work in the Pitch Room. The story, the goal, and the people sit on one page.",
    wash: "radial-gradient(80% 80% at 0% 0%, #F24CAE55, transparent 70%)",
  },
  {
    kicker: "02",
    title: "Back it in ordinary money",
    copy: "Traditional backing comes first. CAD on the pitch. No coin is required to take part.",
    wash: "radial-gradient(80% 80% at 100% 0%, #7CD5F066, transparent 70%)",
  },
  {
    kicker: "03",
    title: "Optional Solana proof",
    copy: "A mint can be attached as proof. This prototype backs on Solana DevNet, and it has not been audited.",
    wash: "radial-gradient(80% 80% at 50% 100%, #FAE70455, transparent 70%)",
  },
];

function volume(project: ShowcaseProject) {
  return project.volume24hUsd == null ? "24h volume not reported" : `24h volume ${usd(project.volume24hUsd)}`;
}

const Plate = ({ project, index }: { project: ShowcaseProject; index: number }) => {
  const reduce = useReducedMotion();
  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ ...spring, delay: index * 0.05 }}
      className="relative"
    >
      <div aria-hidden className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] opacity-80 blur-2xl" style={{ background: halo(project.id) }} />
      <Link to={`/project/${project.id}`} className="group relative block overflow-hidden rounded-[1.7rem] shadow-[0_28px_70px_-36px_rgba(35,31,32,.65)]">
        {project.image && (
          <img src={project.image} alt="" className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.04]" />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#231F20] via-[#231F20]/25 to-[#231F20]/10" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/75">{project.place}</p>
          <h3 className="mt-1 text-2xl font-medium tracking-tight">{project.name}</h3>
          <p className="mt-1 line-clamp-3 text-sm font-light leading-relaxed text-white/85">{project.oneLiner}</p>
        </div>
      </Link>
      {project.solscan && (
        <a
          href={project.solscan}
          target="_blank"
          rel="noreferrer"
          className="absolute left-4 top-4 z-10 inline-flex min-h-11 items-center rounded-full bg-white/90 px-3 text-[11px] font-medium text-[#231F20] shadow-[0_12px_30px_-18px_rgba(35,31,32,.8)] backdrop-blur"
        >
          On-chain · Solscan <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
        </a>
      )}
    </motion.article>
  );
};

const GtaMap = () => (
  <div className="relative overflow-hidden rounded-[2rem] rz-liquid">
    <div className="relative">
    <svg viewBox="0 0 800 500" className="h-auto w-full" role="img" aria-label="Toronto and the Greater Toronto Area">
      <defs>
        <linearGradient id="rhoze-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e7f7fc" />
          <stop offset="100%" stopColor="#7CD5F0" />
        </linearGradient>
        <radialGradient id="rhoze-land" cx="48%" cy="42%" r="68%">
          <stop offset="0%" stopColor="#fff6df" />
          <stop offset="42%" stopColor="#f4efe6" />
          <stop offset="100%" stopColor="#e5f4ef" />
        </radialGradient>
      </defs>
      <rect width="800" height="500" fill="url(#rhoze-land)" />
      <g stroke="#231F20" strokeOpacity="0.06" fill="none">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={`v${i}`} d={`M ${80 + i * 90} 20 C ${70 + i * 90} 180, ${100 + i * 90} 260, ${80 + i * 90} 340`} />
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <path key={`h${i}`} d={`M 20 ${70 + i * 58} C 220 ${60 + i * 58}, 480 ${90 + i * 58}, 780 ${70 + i * 58}`} />
        ))}
      </g>
      <path d="M0 318 C 140 286, 210 352, 320 328 C 430 304, 470 360, 580 342 C 680 326, 730 368, 800 348 V 500 H 0 Z" fill="url(#rhoze-lake)" />
      <ellipse cx="500" cy="352" rx="78" ry="16" fill="#f7f1e4" opacity="0.9" />
      <g fill="#231F20" opacity="0.45" fontSize="13" fontFamily="var(--font-sans)">
        <text x="78" y="250">Mississauga</text>
        <text x="168" y="188">Etobicoke</text>
        <text x="430" y="92">North York</text>
        <text x="600" y="168">Scarborough</text>
        <text x="560" y="78">Markham</text>
        <text x="430" y="470">Lake Ontario</text>
      </g>
      <text x="360" y="230" fill="#231F20" fontSize="22" fontFamily="var(--font-sans)">Toronto</text>
    </svg>
    {PINS.map((pin) => (
      <span key={pin.name} className="absolute z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FAE704] shadow-[0_0_0_6px_rgba(250,231,4,.35)]" style={{ left: pin.x, top: pin.y }} />
    ))}
    </div>
    <ul className="grid gap-2 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
      {PINS.map((pin) => (
        <li key={pin.name}>
          {pin.external ? (
            <a href={pin.href} className="flex min-h-11 items-center justify-between rounded-2xl bg-white/55 px-3 text-sm">
              <span><span className="font-medium">{pin.name}</span><span className="ml-2 font-light text-[#231F20]/60">{pin.note}</span></span>
              <ArrowUpRight className="h-4 w-4" />
            </a>
          ) : (
            <Link to={pin.href} className="flex min-h-11 items-center justify-between rounded-2xl bg-white/55 px-3 text-sm">
              <span><span className="font-medium">{pin.name}</span><span className="ml-2 font-light text-[#231F20]/60">{pin.note}</span></span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          )}
        </li>
      ))}
    </ul>
  </div>
);

type WaitStatus = "idle" | "busy" | "done" | "error";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WAIT_NOTE = "You're on the list. We'll write when the prototype opens further.";
const WAIT_LABEL: Record<WaitStatus, string> = {
  idle: "Join the waitlist",
  busy: "Joining",
  done: "You're in",
  error: "Join the waitlist",
};

function duplicateWaitlist(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "23505") return true;
  return `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase().includes("duplicate");
}

async function saveWaitlist(email: string): Promise<{ status: WaitStatus; note: string }> {
  const clean = email.trim().toLowerCase();
  if (!EMAIL_RE.test(clean)) return { status: "error", note: "Enter a valid email." };
  const { error } = await supabase.from("waitlist").insert({ email: clean });
  if (error && !duplicateWaitlist(error)) return { status: "error", note: "We couldn't add that email. Try again." };
  return { status: "done", note: WAIT_NOTE };
}

const Waitlist = () => {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<WaitStatus>("idle");
  const [note, setNote] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("busy");
    const result = await saveWaitlist(email);
    if (result.status === "done") setEmail("");
    setStatus(result.status);
    setNote(result.note);
  };

  const locked = status === "busy" || status === "done";
  return (
    <WaitlistCard email={email} note={note} label={WAIT_LABEL[status]} locked={locked} onEmail={setEmail} onSubmit={submit} />
  );
};

const WaitlistCard = ({
  email, note, label, locked, onEmail, onSubmit,
}: {
  email: string;
  note: string;
  label: string;
  locked: boolean;
  onEmail: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) => (
  <form onSubmit={onSubmit} className="relative overflow-hidden rounded-[1.7rem] rz-liquid p-5 sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#F24CAE]/40 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-[#7CD5F0]/50 blur-2xl" />
      <p className="relative text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/60">While the prototype scales</p>
      <h2 className="relative mt-2 text-2xl font-medium tracking-tight">Join the waitlist</h2>
      <p className="relative mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
        No pop-up. One email, stored on the RhozeOS waitlist. We'll use it to open the prototype further.
      </p>
      <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="rhoze-waitlist-email">Email</label>
        <input
          id="rhoze-waitlist-email"
          type="email"
          autoComplete="email"
          value={email}
          disabled={locked}
          onChange={(event) => onEmail(event.target.value)}
          placeholder="you@email.com"
          className="h-12 flex-1 rounded-full border border-white/70 bg-white/70 px-4 text-sm text-[#231F20] outline-none placeholder:text-[#231F20]/40"
        />
        <button
          type="submit"
          disabled={locked}
          className="inline-flex h-12 min-h-11 items-center justify-center rounded-full bg-[#FAE704] px-5 text-sm font-medium text-[#231F20] shadow-[0_14px_30px_-18px_rgba(35,31,32,.7)] disabled:opacity-60"
        >
          {label}
        </button>
      </div>
      {note && <p role="status" className="relative mt-3 text-sm font-light text-[#231F20]/80">{note}</p>}
    </form>
);

const ProofRow = ({ project, label }: { project: ShowcaseProject; label: string }) => (
  <div className="grid gap-3 border-t border-white/10 py-4 sm:grid-cols-[1.3fr_1fr_auto] sm:items-center">
    <div>
      <p className="text-base font-medium">{label}</p>
      <p className="mt-1 text-xs font-light text-white/65">
        {project.holders == null ? "Holders not reported" : `${project.holders} holders`}
        {" · "}
        {volume(project)}
        {project.lastTrade ? ` · last trade ${project.lastTrade}` : ""}
      </p>
    </div>
    <p className="text-sm font-light tabular-nums text-white/80">Market cap {usd(project.marketCapUsd)}</p>
    <div className="flex flex-wrap gap-2">
      {project.solscan && (
        <a href={project.solscan} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-3 text-xs font-medium">
          Solscan <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
        </a>
      )}
      {project.gecko && (
        <a href={project.gecko} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-3 text-xs font-medium">
          GeckoTerminal <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
        </a>
      )}
    </div>
  </div>
);

const OsHome = () => {
  const reduce = useReducedMotion();
  const proofs = SHOWCASE_PROJECTS.filter((project) => project.hasToken);

  return (
    <div className="rhoze-stage relative overflow-hidden">
      <div className="rhoze-spectral pointer-events-none absolute inset-0 opacity-80" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <motion.header
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="grid items-end gap-8 lg:grid-cols-[1.3fr_.8fr]"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#231F20]/55">Part 2 of Rhozeland</p>
            <h1 className="mt-3 max-w-3xl text-[clamp(2.6rem,6vw,5.1rem)] font-medium leading-[0.96] tracking-tight text-[#231F20]">
              The live project OS for Toronto.
            </h1>
            <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-[#231F20]/80 sm:text-lg">
              RhozeOS is where creators and brands in Toronto and the GTA pitch the work, raise traditional backing, and can attach optional Solana proof.
              Part 1 is the creative house and the portfolio at{" "}
              <a href="https://www.rhozeland.com" className="underline decoration-[#F24CAE] decoration-2 underline-offset-4">rhozeland.com</a>.
              Rhozeland has been in this city for ten years. This build is an active prototype.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-xs font-medium text-[#231F20]">Solana · DevNet Pre-Audit</span>
              <Link to="/pitch/new" className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white">Start a Pitch</Link>
              <Link to="/pitch" className="inline-flex min-h-11 items-center rounded-full border border-[#231F20] px-4 text-sm font-medium text-[#231F20]">Open the Pitch Room</Link>
            </div>
          </div>
          <Waitlist />
        </motion.header>

        <section className="mt-16 grid gap-4 md:grid-cols-3" aria-label="What RhozeOS is">
          {Ways.map((way) => (
            <article key={way.kicker} className="relative overflow-hidden rounded-[1.6rem] rz-liquid p-5">
              <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: way.wash }} />
              <div className="relative">
                <p className="text-[11px] font-medium tracking-[0.18em] text-[#231F20]/50">{way.kicker}</p>
                <h2 className="mt-3 text-2xl font-medium tracking-tight">{way.title}</h2>
                <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">{way.copy}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="mt-16" aria-label="Toronto and the GTA">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">Where the work is based</p>
              <h2 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Toronto and the GTA.</h2>
            </div>
            <p className="max-w-sm text-sm font-light leading-relaxed text-[#231F20]/70">
              A city map, not a world globe. Pins mark where these projects are based or were produced.
            </p>
          </div>
          <GtaMap />
        </section>

        <section className="mt-16" aria-label="Projects in the prototype">
          <div className="mb-6 max-w-2xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">In the prototype</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Work from the creative house, open as pitches.</h2>
            <p className="mt-3 text-sm font-light leading-relaxed text-[#231F20]/75">
              Photography is the work. On-chain status is a small proof link, never the title. The creative house itself is not a pitch on this board.
            </p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            {SHOWCASE_PROJECTS.map((project, index) => (
              <Plate key={project.id} project={project} index={index} />
            ))}
          </div>
        </section>

        <section className="relative mt-16 overflow-hidden rounded-[2rem] bg-[#231F20] px-5 py-6 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.12),-2px_0_0_0_rgba(242,76,174,.7),2px_0_0_0_rgba(124,213,240,.65),0_40px_90px_-40px_rgba(35,31,32,.7)] sm:px-8 sm:py-8" aria-label="Solana proof">
          <div aria-hidden className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-[#F24CAE]/30 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -right-8 bottom-0 h-40 w-40 rounded-full bg-[#7CD5F0]/25 blur-3xl" />
          <div className="relative">
            <span className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-xs font-medium text-[#231F20]">Solana · DevNet Pre-Audit</span>
            <h2 className="mt-4 max-w-2xl text-3xl font-medium tracking-tight">Proof you can open. No invented volume.</h2>
            <p className="mt-3 max-w-2xl text-sm font-light leading-relaxed text-white/75">
              Backing on this prototype runs on Solana DevNet and has not been audited. The mints below are public mainnet addresses.
              24-hour volume is $0 where a source reported it. RhozeOS is not a coin launchpad. The creative house loyalty coin stays on Part 1. It is not a pitch here.
            </p>
            <div className="mt-6">
              {proofs.map((project) => <ProofRow key={project.id} project={project} label={project.name} />)}
              {LOYALTY_COIN && <ProofRow project={LOYALTY_COIN} label="Creative house loyalty coin" />}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default OsHome;
