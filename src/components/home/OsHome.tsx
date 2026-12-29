/**
 * RhozeOS home, under the depth-dive.
 * The live project OS for Toronto and the GTA.
 */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { StartPitchButton } from "@/components/pitch/StartPitchButton";
import { spring } from "@/lib/motion";
import { saveWaitlist, type WaitStatus } from "@/lib/waitlist";
import { SHOWCASE_PROJECTS, type ShowcaseProject } from "@/lib/rhozeland-projects";

const HALO: Record<string, [string, string]> = {
  "solstalgia-mall": ["rgba(249, 168, 212, 0.42)", "rgba(186, 230, 253, 0.38)"],
  "server-incognito": ["rgba(186, 230, 253, 0.4)", "rgba(254, 243, 199, 0.32)"],
  cozal: ["rgba(186, 230, 253, 0.38)", "rgba(196, 181, 253, 0.34)"],
};

function halo(id: string) {
  const [a, b] = HALO[id] ?? ["rgba(249, 168, 212, 0.36)", "rgba(186, 230, 253, 0.34)"];
  return `radial-gradient(circle at 18% 16%, ${a}, transparent 64%), radial-gradient(circle at 84% 84%, ${b}, transparent 60%)`;
}

const PINS = [
  // Rhozeland is the Toronto content house. The pin does not call it a studio.
  { name: "Rhozeland", note: "Content house", x: "47%", y: "58%", href: "https://www.rhozeland.com", external: true },
  { name: "Server Incognito", note: "Vector Festival", x: "34%", y: "50%", href: "/project/server-incognito", external: false },
  { name: "Cozal", note: "Toronto", x: "56%", y: "46%", href: "/project/cozal", external: false },
  { name: "Solstalgia Mall", note: "Produced here", x: "63%", y: "62%", href: "/project/solstalgia-mall", external: false },
];

const Ways = [
  {
    kicker: "01",
    title: "Pitch the idea",
    copy: "Open Pitch and swipe the work in Flow Mode. The story, the goal, and the people are on the card.",
    wash: "radial-gradient(80% 80% at 0% 0%, rgba(249, 168, 212, 0.22), transparent 70%)",
  },
  {
    kicker: "02",
    title: "Back an artist",
    copy: "Backing means you pay in Canadian dollars to help the artist make the work. You get the reward on the pitch. No coin is required.",
    wash: "radial-gradient(80% 80% at 100% 0%, rgba(186, 230, 253, 0.28), transparent 70%)",
  },
  {
    kicker: "03",
    title: "Stay with the work",
    copy: "Updates, phases, and what backers receive live on the pitch. The page stays about the project.",
    wash: "radial-gradient(80% 80% at 50% 100%, rgba(196, 181, 253, 0.2), transparent 70%)",
  },
];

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
      {/* Cozal Live Run is the flagship pitch, so Home opens that deal room. */}
      <Link to={project.id === "cozal" ? "/pitch/cozal-live-run" : `/project/${project.id}`} className="group relative block overflow-hidden rounded-[1.7rem] shadow-[0_28px_70px_-36px_rgba(35,31,32,.65)]">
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
          <stop offset="100%" stopColor="#D7EEF6" />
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
      <span key={pin.name} className="absolute z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full rhoze-gradient" style={{ left: pin.x, top: pin.y }} />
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

const WAIT_LABEL: Record<WaitStatus, string> = {
  idle: "Join the waitlist",
  busy: "Joining",
  done: "You're in",
  error: "Join the waitlist",
};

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
      <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#F9A8D4]/25 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-[#BAE6FD]/35 blur-2xl" />
      <p className="relative text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/60">Stay in the loop</p>
      <h2 className="relative mt-2 text-2xl font-medium tracking-tight">Join the waitlist</h2>
      <p className="relative mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">
        One email for the Q1 2027 Rhozeland event. The date and venue will be posted when they are set.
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
          className="inline-flex h-12 min-h-11 items-center justify-center rounded-full rhoze-gradient px-5 text-sm font-medium text-[#231F20] shadow-[0_14px_30px_-18px_rgba(35,31,32,.7)] disabled:opacity-60"
        >
          {label}
        </button>
      </div>
      {note && <p role="status" className="relative mt-3 text-sm font-light text-[#231F20]/80">{note}</p>}
    </form>
);

const OsHome = () => {
  const reduce = useReducedMotion();

  return (
    <div className="rhoze-stage relative overflow-hidden">
      {/* Extra bottom space keeps the waitlist form clear of the phone dock. */}
      <div className="relative mx-auto max-w-6xl px-4 py-10 pb-40 sm:px-6 sm:py-16">
        <motion.header
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
          className="grid items-end gap-8 lg:grid-cols-[1.3fr_.8fr]"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#231F20]/55">Toronto</p>
            <h1 className="mt-3 max-w-3xl text-[clamp(2.6rem,6vw,5.1rem)] font-medium leading-[0.96] tracking-tight text-[#231F20]">
              The live project OS for Toronto.
            </h1>
            <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-[#231F20]/80 sm:text-lg">
              RhozeOS is where fans and brands in Toronto and the GTA back artists in Canadian dollars.
              Backing means you pay to help an artist make the work, and you get the reward listed on the pitch.
              Rhozeland has been in this city for ten years. The portfolio is at{" "}
              <a href="https://www.rhozeland.com" className="underline decoration-[#F24CAE] decoration-2 underline-offset-4">rhozeland.com</a>.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <StartPitchButton />
              <Link to="/pitch" className="inline-flex min-h-11 items-center rounded-full border border-white/80 bg-white/45 px-4 text-sm font-medium text-[#231F20] shadow-[0_10px_24px_-18px_rgba(35,31,32,0.4)] backdrop-blur-xl">Open Pitch</Link>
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

        <section className="mt-16" aria-label="Projects open for backing">
          <div className="mb-6 max-w-2xl">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/55">Open now</p>
            <h2 className="mt-2 text-3xl font-medium tracking-tight sm:text-4xl">Projects made with Rhozeland.</h2>
            <p className="mt-3 text-sm font-light leading-relaxed text-[#231F20]/75">
              Projects made with Rhozeland, open for backing in Canadian dollars.
            </p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            {/* Ooak is removed from the showcase list. This filter keeps a stray row off the home grid. */}
            {SHOWCASE_PROJECTS.filter((project) => project.id !== "ooak").map((project, index) => (
              <Plate key={project.id} project={project} index={index} />
            ))}
          </div>
        </section>

      </div>
    </div>
  );
};

export default OsHome;
