/**
 * Home is the front door. A fan can understand the app, open Cozal, and join the waitlist.
 * Brands and artists each get one clear next step.
 */
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { PRODUCT_NAME } from "@/lib/product-name";
import { saveWaitlist, WAITLIST_EVENT_LINE, type WaitStatus } from "@/lib/waitlist";
import { SHOWCASE_PROJECTS } from "@/lib/rhozeland-projects";

const WAIT_LABEL: Record<WaitStatus, string> = {
  idle: "Join the waitlist",
  busy: "Joining",
  done: "You're in",
  error: "Join the waitlist",
};

const OsHome = () => {
  const projects = SHOWCASE_PROJECTS.filter((project) => project.id !== "ooak");
  const cozal = projects.find((project) => project.id === "cozal");

  return (
    <div className="bg-[#F4F6F7] text-[#231F20]">
      {/* Extra bottom space keeps the waitlist form clear of the phone dock. */}
      <div className="mx-auto max-w-5xl px-5 pb-44 pt-10 sm:px-8 sm:pb-24 sm:pt-16">
        <header className="max-w-3xl">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#231F20]/55">{PRODUCT_NAME}</p>
          <h1 className="mt-4 text-4xl font-medium leading-[1.05] tracking-tight sm:text-6xl">
            Fans and brands back artists in Canadian dollars.
          </h1>
          <p className="mt-5 max-w-2xl text-lg font-light leading-relaxed text-[#231F20]/80">
            Pick a project, choose a reward, and pay by card or with USDC. If the goal is missed, you are refunded.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/pitch/cozal-live-run" className="inline-flex h-12 items-center justify-center rounded-full bg-[#231F20] px-6 text-sm font-medium text-white">
              Back Cozal: Live Run
            </Link>
            <Link to="/pitch?view=grid" className="inline-flex h-12 items-center justify-center rounded-full border border-[#231F20]/15 bg-white px-6 text-sm font-medium text-[#231F20]">
              See projects
            </Link>
          </div>
        </header>

        <section className="mt-14 grid gap-4 md:grid-cols-3" aria-label="Who this is for">
          <article className="rounded-3xl bg-white p-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Fans</p>
            <h2 className="mt-3 text-2xl font-medium">Back a project</h2>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">Open a pitch, pick a reward, sign in, and pay. Your backed projects stay in one list.</p>
          </article>
          <article className="rounded-3xl bg-white p-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Brands</p>
            <h2 className="mt-3 text-2xl font-medium">Partner on the work</h2>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">Open the brand packages on a pitch. A request does not charge a card.</p>
            <Link to="/pitch/cozal-live-run?for=brands" className="mt-4 inline-flex text-sm font-medium underline underline-offset-4">See brand packages</Link>
          </article>
          <article className="rounded-3xl bg-white p-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Artists</p>
            <h2 className="mt-3 text-2xl font-medium">Start a pitch</h2>
            <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/75">Write the story, the goal in Canadian dollars, and the rewards fans receive.</p>
            <Link to="/pitch/new" className="mt-4 inline-flex text-sm font-medium underline underline-offset-4">Start a pitch</Link>
          </article>
        </section>

        {cozal && (
          <section className="mt-14" aria-label="Open now">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Open now</p>
            <Link to="/pitch/cozal-live-run" className="mt-4 grid overflow-hidden rounded-[28px] bg-[#0818e4] text-white md:grid-cols-2">
              <div className="flex flex-col justify-end p-8 sm:p-10">
                <p className="text-xs uppercase tracking-[0.16em] text-white/70">Toronto</p>
                <h2 className="mt-3 text-4xl font-medium tracking-tight">Cozal: Live Run</h2>
                <p className="mt-3 max-w-md text-sm font-light leading-relaxed text-white/85">{cozal.oneLiner}</p>
                <span className="mt-6 inline-flex h-12 w-fit items-center rounded-full bg-white px-5 text-sm font-medium text-[#231F20]">Back this project</span>
              </div>
              <img src="/projects/cozal/run/portrait-04.jpg" alt="" className="h-72 w-full object-cover object-top md:h-full" />
            </Link>
          </section>
        )}

        <section className="mt-14" aria-label="More projects">
          <h2 className="text-2xl font-medium tracking-tight">More projects</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {projects.filter((project) => project.id !== "cozal").map((project) => (
              <li key={project.id}>
                <Link to={`/project/${project.id}`} className="block overflow-hidden rounded-3xl bg-white">
                  {project.image && <img src={project.image} alt="" className="aspect-[16/10] w-full object-cover" />}
                  <div className="p-5">
                    <p className="text-xs uppercase tracking-[0.14em] text-[#231F20]/50">{project.place}</p>
                    <h3 className="mt-1 text-xl font-medium">{project.name}</h3>
                    <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/70">{project.oneLiner}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14">
          <Waitlist />
        </section>
      </div>
    </div>
  );
};

function Waitlist() {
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
    <form onSubmit={submit} className="rounded-[28px] bg-white p-6 sm:p-8">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/50">Q1 2027</p>
      <h2 className="mt-2 text-2xl font-medium">Join the event waitlist</h2>
      <p className="mt-2 max-w-xl text-sm font-light leading-relaxed text-[#231F20]/75">{WAITLIST_EVENT_LINE}</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="rhoze-waitlist-email">Email</label>
        <input
          id="rhoze-waitlist-email"
          type="email"
          autoComplete="email"
          value={email}
          disabled={locked}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@email.com"
          className="h-12 flex-1 rounded-full border border-[#231F20]/10 bg-[#F4F6F7] px-4 text-sm outline-none"
        />
        <button type="submit" disabled={locked} className="inline-flex h-12 items-center justify-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white disabled:opacity-60">
          {WAIT_LABEL[status]}
        </button>
      </div>
      {note && <p role="status" className="mt-3 text-sm text-[#231F20]/80">{note}</p>}
    </form>
  );
}

export default OsHome;
