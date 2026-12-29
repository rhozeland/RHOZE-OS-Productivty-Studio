/**
 * Interactive Cozal demo. Fan, Brand, and Artist each click through the real journey.
 * Nothing here charges a card or writes a row.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_PACKAGES, DEMO_REWARDS } from "@/components/home/home-media";

type Role = "fan" | "brand" | "artist";

const ROLES: { id: Role; label: string; line: string }[] = [
  { id: "fan", label: "Fan", line: "Pick a reward and back the project." },
  { id: "brand", label: "Brand", line: "See the packages and send a request." },
  { id: "artist", label: "Artist", line: "Start a pitch for the next project." },
];

export function HomeDemo() {
  const [role, setRole] = useState<Role>("fan");
  const [step, setStep] = useState(0);
  const current = ROLES.find((item) => item.id === role) ?? ROLES[0];

  const choose = (next: Role) => {
    setRole(next);
    setStep(0);
  };

  return (
    <section id="demo" className="scroll-mt-24 pb-12 pt-12 sm:scroll-mt-28 sm:pb-24 sm:pt-28">
      {/* Phone padding stays tight so the first demo action sits on the same screen as the role switch. */}
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <h2 className="text-[32px] font-medium tracking-tight text-[#231F20] sm:text-5xl">Try Rhoze</h2>
        <p className="mt-3 max-w-xl text-base text-[#231F20]/80 sm:text-lg">
          Fans, brands, and artists each have a short path on Cozal: Live Run. This preview does not charge or save anything.
        </p>
        <div className="mt-8 inline-flex rounded-full bg-white p-1 ring-1 ring-[#231F20]/10" role="tablist" aria-label="Demo role">
          {ROLES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={role === item.id}
              onClick={() => choose(item.id)}
              className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${role === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-[#231F20]/70">{current.line}</p>
        <div className="mt-6 overflow-hidden rounded-[28px] bg-white shadow-[0_20px_50px_-32px_rgba(35,31,32,0.35)] ring-1 ring-[#231F20]/10">
          <div className="flex items-center gap-2 border-b border-[#231F20]/10 px-4 py-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
            <p className="ml-2 text-sm text-[#231F20]/70">Cozal: Live Run</p>
          </div>
          <div className="grid md:grid-cols-[0.85fr_1.15fr]">
            {/* The same portrait stays on screen so each step still looks like the real pitch. */}
            <img
              src="/projects/cozal/run/portrait-04.jpg"
              alt=""
              loading="lazy"
              className="hidden h-full min-h-[24rem] w-full object-cover object-top md:block"
            />
            <div className="p-5 sm:p-8">
              {/* Short crop on a phone so See rewards stays above the fold. */}
              <img
                src="/projects/cozal/run/portrait-04.jpg"
                alt=""
                loading="lazy"
                className="mb-4 h-40 w-full rounded-[20px] object-cover object-top md:hidden"
              />
              {role === "fan" && <FanDemo step={step} onStep={setStep} />}
              {role === "brand" && <BrandDemo step={step} onStep={setStep} />}
              {role === "artist" && <ArtistDemo step={step} onStep={setStep} />}
            </div>
          </div>
        </div>
        <StepBar step={step} />
      </div>
    </section>
  );
}

function StepBar({ step }: { step: number }) {
  return (
    <ol className="mt-5 flex items-center gap-2" aria-label="Demo progress">
      {[0, 1, 2].map((item) => (
        <li key={item} className={`h-2 rounded-full transition-all ${item <= step ? "w-8 bg-[#231F20]" : "w-2 bg-[#231F20]/20"}`} />
      ))}
    </ol>
  );
}

function FanDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const [reward, setReward] = useState<(typeof DEMO_REWARDS)[number] | null>(null);
  if (step === 0) {
    return (
      <DemoIntro
        kicker="Fan"
        title="Cozal: Live Run"
        body="Help Cozal take the music live and on camera, with the team behind Sefra and Holy Water."
        action="See rewards"
        onAction={() => onStep(1)}
      />
    );
  }
  if (step === 1) {
    return (
      <div>
        <p className="text-sm font-medium text-[#231F20]">Pick a reward</p>
        <ul className="mt-4 grid gap-3">
          {DEMO_REWARDS.map((item) => (
            <li key={item.name}>
              <button
                type="button"
                onClick={() => setReward(item)}
                className={`w-full rounded-[18px] bg-[#F4F6F7] px-4 py-3 text-left ring-1 ${reward?.name === item.name ? "ring-[#231F20]" : "ring-transparent"}`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-base font-medium">{item.name}</span>
                  <span className="text-sm tabular-nums text-[#231F20]/70">${item.amount}</span>
                </span>
                <span className="mt-1 block text-sm text-[#231F20]/70">{item.detail}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" disabled={!reward} onClick={() => onStep(2)} className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white disabled:opacity-40">
          Back this
        </button>
      </div>
    );
  }
  return (
    <DemoDone
      title="Demo only. No payment was taken."
      body={`You picked ${reward?.name ?? "a reward"}. On the real pitch, Back this opens checkout.`}
      href="/pitch/cozal-live-run"
      label="Open Cozal: Live Run"
    />
  );
}

function BrandDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  if (step === 0) {
    return (
      <DemoIntro
        kicker="Brand"
        title="Partner on the Live Run"
        body="A brand can read the packages and ask to take part. A request does not charge a card."
        action="See brand packages"
        onAction={() => onStep(1)}
      />
    );
  }
  if (step === 1) {
    return (
      <div>
        <p className="text-sm font-medium">Brand packages</p>
        <ul className="mt-4 grid gap-3">
          {DEMO_PACKAGES.map((item) => (
            <li key={item.name}>
              <button
                type="button"
                onClick={() => setPicked(item.name)}
                className={`w-full rounded-[18px] bg-[#F4F6F7] px-4 py-3 text-left ring-1 ${picked === item.name ? "ring-[#231F20]" : "ring-transparent"}`}
              >
                <span className="block text-base font-medium">{item.name}</span>
                <span className="mt-1 block text-sm text-[#231F20]/70">Custom quote</span>
                <span className="mt-1 block text-sm text-[#231F20]/70">{item.detail}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" disabled={!picked} onClick={() => onStep(2)} className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white disabled:opacity-40">
          Request this package
        </button>
      </div>
    );
  }
  return (
    <DemoDone
      title="Demo only. No request was sent."
      body={`You picked ${picked ?? "a package"}. On the real pitch, a brand request does not charge a card.`}
      href="/pitch/cozal-live-run?for=brands"
      label="See brand packages"
    />
  );
}

function ArtistDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  if (step === 0) {
    return (
      <DemoIntro
        kicker="Artist"
        title="Start a pitch"
        body="An artist writes the story, sets a goal in Canadian dollars, and names the rewards fans receive."
        action="Write the pitch"
        onAction={() => onStep(1)}
      />
    );
  }
  if (step === 1) {
    return (
      <form
        className="max-w-lg"
        onSubmit={(event) => {
          event.preventDefault();
          onStep(2);
        }}
      >
        <label className="text-sm font-medium" htmlFor="demo-pitch-title">Project title</label>
        <input
          id="demo-pitch-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Name the project"
          className="mt-2 h-12 w-full rounded-2xl border border-[#231F20]/15 bg-[#F4F6F7] px-4 text-base outline-none"
        />
        <label className="mt-4 block text-sm font-medium" htmlFor="demo-pitch-story">Story</label>
        <textarea
          id="demo-pitch-story"
          value={story}
          onChange={(event) => setStory(event.target.value)}
          placeholder="What the project is, and what backers help make."
          rows={3}
          className="mt-2 w-full rounded-2xl border border-[#231F20]/15 bg-[#F4F6F7] px-4 py-3 text-base outline-none"
        />
        <p className="mt-4 text-sm text-[#231F20]/70">The goal and rewards stay on this preview. Nothing is saved.</p>
        <button type="submit" className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
          Preview the pitch
        </button>
      </form>
    );
  }
  return (
    <DemoDone
      title="Demo only. No pitch was saved."
      body={`${title.trim() || "Your pitch"} stays in this preview. Start a real pitch when you are ready.`}
      href="/pitch/new"
      label="Start a pitch"
    />
  );
}

function DemoIntro({ kicker, title, body, action, onAction }: { kicker: string; title: string; body: string; action: string; onAction: () => void }) {
  return (
    <div className="flex flex-col justify-center md:min-h-[16rem]">
      <p className="text-sm font-medium text-[#231F20]/70">{kicker}</p>
      <h3 className="mt-2 text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-relaxed text-[#231F20]/80">{body}</p>
      <button type="button" onClick={onAction} className="mt-6 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
        {action}
      </button>
    </div>
  );
}

function DemoDone({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <div className="flex min-h-[16rem] flex-col justify-center">
      <h3 className="text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-relaxed text-[#231F20]/80">{body}</p>
      <Link to={href} className="mt-6 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
        {label}
      </Link>
    </div>
  );
}
