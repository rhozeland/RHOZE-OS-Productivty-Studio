/**
 * Interactive Cozal demo. Fan, Brand, and Artist each click through the real journey.
 * Nothing here charges a card or writes a row.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_PACKAGES, DEMO_PORTRAIT, DEMO_REWARDS } from "@/components/home/home-media";
import { formatCadShort } from "@/lib/backer-format";

type Role = "fan" | "brand" | "artist";

const ROLES: { id: Role; label: string; line: string }[] = [
  { id: "fan", label: "Fan", line: "Pick a reward and back the project." },
  { id: "brand", label: "Brand", line: "See the packages and send a request." },
  { id: "artist", label: "Artist", line: "Start a pitch for the next project." },
];

const STEPS = ["Project", "Choice", "Done"] as const;

export function HomeDemo() {
  const [role, setRole] = useState<Role>("fan");
  const [step, setStep] = useState(0);
  const current = ROLES.find((item) => item.id === role) ?? ROLES[0];

  const choose = (next: Role) => {
    setRole(next);
    setStep(0);
  };

  return (
    <section id="demo" className="scroll-mt-24 pb-12 pt-8 sm:scroll-mt-28 sm:pb-24 sm:pt-16">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <h2 className="font-display text-[40px] font-medium tracking-tight text-[#231F20] sm:text-5xl lg:text-[56px]">Try Rhoze</h2>
        <p className="mt-3 max-w-xl text-base text-[#231F20]/80 sm:text-lg">
          Fans, brands, and artists each have a short path on Cozal: Live Run. This preview does not charge or save anything.
        </p>
        <div className="mt-8 inline-flex rounded-full bg-white p-1 shadow-[0_10px_24px_-18px_rgba(35,31,32,0.35)]" role="tablist" aria-label="Demo role">
          {ROLES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-liquid-glass="off"
              aria-selected={role === item.id}
              onClick={() => choose(item.id)}
              className={`min-h-11 rounded-full px-4 text-sm font-medium transition ${role === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-[#231F20]/70">{current.line}</p>
        <div className="mt-6 overflow-hidden rounded-[32px] bg-white shadow-[0_28px_70px_-32px_rgba(35,31,32,0.42)]">
          <DemoChrome step={step} />
          <div className="grid md:grid-cols-[0.92fr_1.08fr]">
            {/* The standing portrait stays on screen so each step still looks like the real pitch. */}
            <img
              src={DEMO_PORTRAIT}
              alt="Cozal standing in a patterned shirt on a blue backdrop"
              loading="lazy"
              className="hidden h-full min-h-[36rem] w-full object-cover object-top md:block"
            />
            <div className="flex flex-col p-5 sm:p-8">
              <img
                src={DEMO_PORTRAIT}
                alt=""
                loading="lazy"
                className="mb-4 h-56 w-full rounded-[20px] object-cover object-top md:hidden"
              />
              {/* Goal and progress match the live Cozal pitch, so the first screen is not an empty panel. */}
              <DemoGoal step={step} />
              {role === "fan" && <FanDemo step={step} onStep={setStep} />}
              {role === "brand" && <BrandDemo step={step} onStep={setStep} />}
              {role === "artist" && <ArtistDemo step={step} onStep={setStep} />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function DemoGoal({ step }: { step: number }) {
  // The bar fills as the visitor moves through the preview. No real pledge is recorded.
  const width = step === 0 ? "8%" : step === 1 ? "46%" : "100%";
  return (
    <div className="mb-6 rounded-[20px] bg-[#F4F6F7] px-4 py-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/70">Goal</p>
          <p className="mt-1 text-3xl font-medium tabular-nums tracking-tight">{formatCadShort(10000)}</p>
        </div>
        <p className="text-sm text-[#231F20]/70">{formatCadShort(0)} pledged</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#231F20]/10">
        <div className="h-full rounded-full bg-[#231F20] transition-[width] duration-300" style={{ width }} />
      </div>
    </div>
  );
}

function DemoChrome({ step }: { step: number }) {
  return (
    <div className="border-b border-[#231F20]/10 px-4 py-3 sm:px-5">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <p className="ml-2 text-sm text-[#231F20]/70">rhoze / Cozal: Live Run</p>
      </div>
      {/* Named steps and a filled bar show where the visitor is in the product. */}
      <ol className="mt-3 grid grid-cols-3 gap-2" aria-label="Demo progress">
        {STEPS.map((label, index) => (
          <li key={label} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${index <= step ? "bg-[#231F20]" : "bg-[#231F20]/15"}`} />
            <span className={`mt-1.5 block truncate text-xs font-medium ${index <= step ? "text-[#231F20]" : "text-[#231F20]/70"}`}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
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
        facts={DEMO_REWARDS.map((item) => `${item.name} · ${formatCadShort(item.amount)}`)}
      />
    );
  }
  if (step === 1) {
    return (
      <ChoiceStep
        heading="Pick a reward"
        action="Back this"
        ready={!!reward}
        onNext={() => onStep(2)}
        items={DEMO_REWARDS.map((item) => ({
          name: item.name,
          meta: formatCadShort(item.amount),
          detail: item.detail,
          selected: reward?.name === item.name,
          onPick: () => setReward(item),
        }))}
      />
    );
  }
  return <DemoDone title="Demo only. No payment was taken." body={`You picked ${reward?.name ?? "a reward"}. On the real pitch, Back this opens checkout.`} href="/pitch/cozal-live-run" label="Open Cozal: Live Run" />;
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
        facts={DEMO_PACKAGES.map((item) => item.name)}
      />
    );
  }
  if (step === 1) {
    return (
      <ChoiceStep
        heading="Brand packages"
        action="Request this package"
        ready={!!picked}
        onNext={() => onStep(2)}
        items={DEMO_PACKAGES.map((item) => ({
          name: item.name,
          meta: "Custom quote",
          detail: item.detail,
          selected: picked === item.name,
          onPick: () => setPicked(item.name),
        }))}
      />
    );
  }
  return <DemoDone title="Demo only. No request was sent." body={`You picked ${picked ?? "a package"}. On the real pitch, a brand request does not charge a card.`} href="/pitch/cozal-live-run?for=brands" label="See brand packages" />;
}

/** One list for rewards and brand packages, so the two demo paths stay the same shape. */
function ChoiceStep({ heading, action, ready, onNext, items }: {
  heading: string;
  action: string;
  ready: boolean;
  onNext: () => void;
  items: { name: string; meta: string; detail: string; selected: boolean; onPick: () => void }[];
}) {
  return (
    <div>
      <p className="text-sm font-medium text-[#231F20]">{heading}</p>
      <ul className="mt-4 grid gap-3">
        {items.map((item) => (
          <li key={item.name}>
            <button type="button" data-liquid-glass="off" onClick={item.onPick} className={`w-full rounded-[18px] bg-[#F4F6F7] px-4 py-3 text-left ${item.selected ? "ring-2 ring-[#231F20]" : ""}`}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-base font-medium">{item.name}</span>
                <span className="text-sm tabular-nums text-[#231F20]/70">{item.meta}</span>
              </span>
              <span className="mt-1 block text-sm text-[#231F20]/70">{item.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" data-liquid-glass="off" disabled={!ready} onClick={onNext} className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white disabled:opacity-40">
        {action}
      </button>
    </div>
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
        facts={["Story", "Goal in Canadian dollars", "Rewards for fans"]}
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
          className="mt-2 h-12 min-h-[48px] w-full rounded-2xl border border-[#231F20]/15 bg-[#F4F6F7] px-4 text-base outline-none"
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
        <button type="submit" data-liquid-glass="off" className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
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

function DemoIntro({ kicker, title, body, action, onAction, facts }: { kicker: string; title: string; body: string; action: string; onAction: () => void; facts: string[] }) {
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-sm font-medium text-[#231F20]/70">{kicker}</p>
      <h3 className="mt-2 font-display text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-relaxed text-[#231F20]/80">{body}</p>
      {/* The first step already shows the real choices, so the panel is not empty. */}
      <ul className="mt-5 grid gap-2">
        {facts.map((fact) => (
          <li key={fact} className="rounded-2xl bg-[#F4F6F7] px-4 py-3 text-sm font-medium text-[#231F20]">{fact}</li>
        ))}
      </ul>
      <button type="button" data-liquid-glass="off" onClick={onAction} className="mt-6 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
        {action}
      </button>
    </div>
  );
}

function DemoDone({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <div className="flex min-h-[16rem] flex-col justify-center">
      <h3 className="font-display text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-relaxed text-[#231F20]/80">{body}</p>
      <Link to={href} data-liquid-glass="off" className="mt-6 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
        {label}
      </Link>
    </div>
  );
}
