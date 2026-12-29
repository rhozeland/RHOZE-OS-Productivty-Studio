/**
 * Interactive Cozal demo. Fan, Brand, and Artist each click through the real journey.
 * Nothing here charges a card or writes a row. The waitlist at the end uses the shared form.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { DEMO_PACKAGES, DEMO_PORTRAIT, DEMO_REWARDS } from "@/components/home/home-media";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { formatCadShort } from "@/lib/backer-format";

type Role = "fan" | "brand" | "artist";

const ROLES: { id: Role; label: string }[] = [
  { id: "fan", label: "Fan" },
  { id: "brand", label: "Brand" },
  { id: "artist", label: "Artist" },
];

export function HomeDemo() {
  const [role, setRole] = useState<Role>("fan");
  const [step, setStep] = useState(0);

  const choose = (next: Role) => {
    // One state drives the pill, the panel, and the step count.
    setRole(next);
    setStep(0);
  };

  return (
    <section id="demo" className="scroll-mt-24 px-5 py-12 sm:px-8 sm:py-20">
      <div className="mx-auto max-w-[1280px]">
        <h2 className="font-display text-[32px] font-medium leading-9 tracking-tight text-[#231F20] sm:text-[48px] sm:leading-[52px]">Try Rhoze</h2>
        <p className="mt-3 max-w-xl text-base leading-6 text-[#231F20]/80">
          Explore Cozal's project. Nothing is saved or charged.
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
              className={`min-h-11 rounded-full px-4 text-sm font-medium ${role === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-6 overflow-hidden rounded-[24px] bg-white shadow-[0_28px_70px_-32px_rgba(35,31,32,0.42)]">
          {/* Phone drops the browser chrome so the working step stays on screen. */}
          <DemoChrome step={step} />
          <div className="grid md:grid-cols-[0.92fr_1.08fr]">
            <img
              src={DEMO_PORTRAIT}
              alt="Cozal standing in a patterned shirt on a blue backdrop"
              loading="lazy"
              className="hidden h-full max-h-[420px] min-h-[22rem] w-full object-cover object-top md:block"
            />
            <div className="flex flex-col justify-center p-5 sm:p-6">
              <img
                src={DEMO_PORTRAIT}
                alt=""
                loading="lazy"
                className="mb-3 h-24 w-full rounded-[20px] object-cover object-top md:hidden"
              />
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
  const width = step === 0 ? "8%" : step === 1 ? "46%" : "100%";
  return (
    <div className="mb-3 rounded-[20px] bg-[#F4F6F7] px-4 py-3 sm:mb-5 sm:py-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/70">Goal · CAD</p>
          {/* Phone keeps the goal smaller so See rewards stays on the first screen. */}
          <p className="mt-1 text-2xl font-medium tabular-nums tracking-tight sm:text-3xl">{formatCadShort(10000)}</p>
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
    <div className="hidden border-b border-[#231F20]/10 px-5 py-3 md:block">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#231F20]/15" />
        <p className="ml-2 text-sm text-[#231F20]/70">rhoze / Cozal: Live Run</p>
      </div>
      <p className="mt-2 text-sm font-medium text-[#231F20]">Step {step + 1} of 3</p>
    </div>
  );
}

function FanDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const [reward, setReward] = useState<(typeof DEMO_REWARDS)[number] | null>(null);
  if (step === 0) {
    return (
      <DemoIntro
        title="Cozal: Live Run"
        body="Help Cozal take his music live and on camera, with the team behind Sefra and Holy Water."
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
        action="Preview backing"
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
  return (
    <DemoDone
      title="Demo only. No payment was taken."
      body={`You picked ${reward?.name ?? "a reward"}. ${reward?.detail ?? "On the real pitch, Back this opens checkout."}`}
      href="/pitch/cozal-live-run"
      label="Open Cozal: Live Run"
    />
  );
}

function BrandDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = DEMO_PACKAGES.find((item) => item.name === picked);
  if (step === 0) {
    return (
      <DemoIntro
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
        action="Preview this request"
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
  return (
    <DemoDone
      title="Demo only. No request was sent."
      body={`${chosen?.name ?? "This package"}: ${chosen?.detail ?? "A brand request does not charge a card."}`}
      href="/pitch/cozal-live-run?for=brands"
      label="See brand packages"
    />
  );
}

function ArtistDemo({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  if (step === 0) {
    return (
      <DemoIntro
        title="Cozal: Live Run"
        body="The Live Run funds live sessions and streams, filmed with Rhozeland, so each moment also becomes video."
        action="See progress"
        onAction={() => onStep(1)}
        facts={["Front Row · CA$25", "Backstage · CA$100", "Producer Circle · CA$500"]}
      />
    );
  }
  if (step === 1) {
    return (
      <div>
        <p className="text-sm font-medium text-[#231F20]">Project progress</p>
        <p className="mt-3 text-base leading-6 text-[#231F20]/80">
          Funding closes February 13, 2027. Production dates are set with Cozal once the round closes.
        </p>
        <ul className="mt-4 grid gap-2">
          <li className="rounded-2xl bg-[#F4F6F7] px-4 py-3 text-sm font-medium">Goal · {formatCadShort(10000)}</li>
          <li className="rounded-2xl bg-[#F4F6F7] px-4 py-3 text-sm font-medium">{formatCadShort(0)} pledged in this preview</li>
        </ul>
        <StepAction step={1} label="Preview a fan update" onClick={() => onStep(2)} />
      </div>
    );
  }
  return (
    <DemoDone
      title="Demo only. No update was posted."
      body="Front Row backers get their name in the thank-you credits and the recap of the Live Run."
      href="/pitch/cozal-live-run"
      label="Open Cozal: Live Run"
    />
  );
}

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
              <span className="mt-1 block text-sm leading-5 text-[#231F20]/70">{item.detail}</span>
            </button>
          </li>
        ))}
      </ul>
      <StepAction step={1} label={action} onClick={onNext} disabled={!ready} />
    </div>
  );
}

function DemoIntro({ title, body, action, onAction, facts }: { title: string; body: string; action: string; onAction: () => void; facts: string[] }) {
  return (
    <div className="flex flex-1 flex-col">
      <h3 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">{title}</h3>
      <p className="mt-2 max-w-md text-base leading-6 text-[#231F20]/80 sm:mt-3">{body}</p>
      <ul className="mt-3 grid gap-2 sm:mt-4">
        {facts.map((fact) => (
          <li key={fact} className="rounded-2xl bg-[#F4F6F7] px-4 py-2 text-sm font-medium text-[#231F20] sm:py-3">{fact}</li>
        ))}
      </ul>
      <StepAction step={0} label={action} onClick={onAction} />
    </div>
  );
}

function DemoDone({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-[#231F20] md:hidden">Step 3 of 3</p>
      <h3 className="mt-2 font-display text-3xl font-medium tracking-tight">{title}</h3>
      <p className="mt-3 max-w-md text-base leading-6 text-[#231F20]/80">{body}</p>
      <Link to={href} data-liquid-glass="off" className="mt-5 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
        {label}
      </Link>
      {/* Each path ends on the same event waitlist as the hero. */}
      <div id="demo-waitlist" className="mt-6">
        <WaitlistForm id="rhoze-demo-email" compact />
      </div>
    </div>
  );
}

function StepAction({ step, label, onClick, disabled = false }: { step: number; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-4 sm:mt-5">
      <button type="button" data-liquid-glass="off" disabled={disabled} onClick={onClick} className="inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white disabled:opacity-40">
        {label}
      </button>
      <p className="text-sm font-medium text-[#231F20]/70">Step {step + 1} of 3</p>
    </div>
  );
}
