/**
 * Interactive Cozal demo. Fan, Brand and Artist click through backing,
 * rewards and following the work. Nothing is sent or charged.
 * The detail panel always shows the current step, never an empty card.
 */
import { useMemo, useState } from "react";
import { DEMO_MEDIA, DEMO_PACKAGES, DEMO_REWARDS } from "@/components/home/home-media";
import { RzWaitlist } from "@/components/rz/RzWaitlist";

type Role = "fan" | "brand" | "artist";

type Step = {
  side: [string, string];
  title: string;
  body: string;
  row: [string, string, string];
  action: string;
  result: string;
  img: string;
  imgAlt: string;
  picks?: { name: string; meta: string }[];
  end?: boolean;
};

const ROLES: { id: Role; label: string }[] = [
  { id: "fan", label: "Fan" },
  { id: "brand", label: "Brand" },
  { id: "artist", label: "Artist" },
];

const STEPS: Record<Role, Step[]> = {
  fan: [
    { side: ["Find a project", "See what Cozal is making."], title: "Cozal: Live Run", body: "Back the Live Run, pick a reward, and follow the rehearsals as they happen.", row: ["Holy Water", "Release", DEMO_MEDIA.cover], action: "See rewards", result: "Open a project to see the rewards.", img: DEMO_MEDIA.cyan, imgAlt: "Cozal in sunglasses and a denim jacket on the Holy Water set" },
    { side: ["Pick a reward", "Front Row, Backstage or Producer Circle."], title: "Pick a reward", body: "These are the same CAD rewards listed on Cozal: Live Run.", row: ["Front Row", "CA$25", DEMO_MEDIA.cover], action: "Preview backing", result: "Choose a reward, then preview backing.", img: DEMO_MEDIA.cyan, imgAlt: "Cozal in sunglasses and a denim jacket on the Holy Water set", picks: DEMO_REWARDS.map((item) => ({ name: item.name, meta: item.amount })) },
    { side: ["Follow the work", "Updates land after you back."], title: "Follow the work", body: "After you back, Cozal posts rehearsals and stills so you can follow the Live Run.", row: ["From the set", "New update", DEMO_MEDIA.wall], action: "Join the waitlist", result: "You previewed backing and following the work.", img: DEMO_MEDIA.wall, imgAlt: "Cozal crouching in sunglasses against a cyan wall", end: true },
  ],
  brand: [
    // Brand steps show Cozal himself. The Sefra cover performer is not his picture.
    { side: ["Meet the artist", "Start with the work."], title: "Meet Cozal", body: "A brand starts with the Live Run, then picks a package.", row: ["Holy Water", "Selected work", DEMO_MEDIA.portrait], action: "See brand packages", result: "Start with the artist’s work.", img: DEMO_MEDIA.portrait, imgAlt: "Cozal in sunglasses and a scarf on red" },
    { side: ["Pick a package", "Presenting, Session or Content."], title: "Brand packages", body: "These are the same packages listed on the Cozal pitch. A request does not charge a card.", row: ["Presenting partner", "Custom quote", DEMO_MEDIA.portrait], action: "Preview this request", result: "Choose a package to preview the request.", img: DEMO_MEDIA.portrait, imgAlt: "Cozal in sunglasses and a scarf on red", picks: DEMO_PACKAGES.map((item) => ({ name: item.name, meta: "Custom quote" })) },
    { side: ["Send interest", "The artist can review it."], title: "Interest ready", body: "On the real pitch, this request goes to Cozal. This preview sends nothing.", row: ["Live Run", "Brand request", DEMO_MEDIA.portrait], action: "Join the waitlist", result: "You previewed a brand package.", img: DEMO_MEDIA.portrait, imgAlt: "Cozal in sunglasses and a scarf on red", end: true },
  ],
  artist: [
    { side: ["Plan the project", "See the rewards fans can pick."], title: "Live Run plan", body: "Fans can pick Front Row, Backstage or Producer Circle, then follow the work.", row: ["Front Row", "CA$25", DEMO_MEDIA.cover], action: "See progress", result: "See where the project stands.", img: DEMO_MEDIA.cyan, imgAlt: "Cozal in sunglasses and a denim jacket on the Holy Water set" },
    { side: ["Share an update", "Preview before it goes out."], title: "Share an update", body: "Give backers a look from the set so they can follow the work.", row: ["From the set", "Draft", DEMO_MEDIA.wall], action: "Post update", result: "Preview the post before it goes out.", img: DEMO_MEDIA.wall, imgAlt: "Cozal crouching in sunglasses against a cyan wall" },
    { side: ["Reach followers", "Fans see it after they back."], title: "Update posted", body: "Followers open the still and keep following the Live Run.", row: ["From the set", "Published", DEMO_MEDIA.wall], action: "Join the waitlist", result: "Switch to Fan to see the same update.", img: DEMO_MEDIA.wall, imgAlt: "Cozal crouching in sunglasses against a cyan wall", end: true },
  ],
};

export function HomeDemo() {
  const demo = useDemoState();
  return (
    <section className="demo" id="demo">
      <div className="wrap">
        <DemoIntro demo={demo} />
        <div className="stage r" style={{ ["--i" as string]: 3 }}>
          <DemoDevice demo={demo} />
          <DemoSteps demo={demo} />
        </div>
        <p className="result-text r" aria-live="polite">{demo.current.result}</p>
        {demo.current.end && (
          <div className="demo-end" id="demo-waitlist">
            <h3 className="h3">Want in early?</h3>
            <RzWaitlist id="e2" note={false} />
          </div>
        )}
      </div>
    </section>
  );
}

function useDemoState() {
  const [role, setRole] = useState<Role>("fan");
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const current = STEPS[role][step];
  const ready = !current.picks || !!pick;
  const chooseRole = (next: Role) => { setRole(next); setStep(0); setPick(null); };
  const jump = (next: number) => { setStep(next); setPick(null); };
  const advance = () => advanceDemo({ current, ready, setStep, setPick });
  const row = useMemo(() => pickedRow(current, pick), [pick, current]);
  return { role, step, pick, current, ready, chooseRole, jump, advance, row, setPick };
}

type DemoState = ReturnType<typeof useDemoState>;

function advanceDemo({ current, ready, setStep, setPick }: {
  current: Step;
  ready: boolean;
  setStep: (update: (value: number) => number) => void;
  setPick: (value: string | null) => void;
}) {
  if (current.end) {
    document.getElementById("demo-waitlist")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (!ready) return;
  setStep((value) => Math.min(2, value + 1));
  setPick(null);
}

function pickedRow(current: Step, pick: string | null): [string, string, string] {
  if (!pick || !current.picks) return current.row;
  const chosen = current.picks.find((item) => item.name === pick);
  if (!chosen) return current.row;
  return [chosen.name, chosen.meta, current.row[2]];
}

function DemoIntro({ demo }: { demo: DemoState }) {
  const roleIndex = ROLES.findIndex((item) => item.id === demo.role);
  return (
    <>
      <div className="demo-head r">
        <h2 className="h2">Try Rhoze</h2>
        <p className="muted">Click through Cozal: Live Run the way a fan, a brand or an artist would.</p>
        {/* One How it works step for the existing scan-to-back QR. No new checkout. */}
        <p className="muted demo-scan">Scan the event poster QR, open the project, and tap Back.</p>
      </div>
      <div className="seg r" style={{ ["--i" as string]: 1 }} role="tablist" aria-label="See Rhoze as">
        <span className="seg-ind" aria-hidden="true" style={{ transform: `translateX(${roleIndex * 100}%)` }} />
        {ROLES.map((item) => (
          <button key={item.id} role="tab" type="button" aria-selected={demo.role === item.id} onClick={() => demo.chooseRole(item.id)}>{item.label}</button>
        ))}
      </div>
      <p className="small muted demo-note r" style={{ ["--i" as string]: 2 }}>Interactive preview. Nothing is sent or published.</p>
    </>
  );
}

function DemoDevice({ demo }: { demo: DemoState }) {
  return (
    <div className="device" aria-live="polite">
      <div className="device-screen">
        <DemoTop onReset={() => demo.chooseRole("fan")} />
        <div className="app-main">
          <DemoMedia step={demo.current} />
          <DemoBody demo={demo} />
        </div>
        <div className="app-tabs" aria-hidden="true"><span className="on">Discover</span><span>Following</span><span>Updates</span><span>You</span></div>
      </div>
    </div>
  );
}

function DemoTop({ onReset }: { onReset: () => void }) {
  return (
    <div className="app-top">
      <span className="app-brand"><img src="/rz/rhozeland-mark-mono.png" alt="" />Rhoze</span>
      <nav className="app-nav" aria-label="App sections"><span className="on">Discover</span><span>Following</span><span>Updates</span></nav>
      <span className="app-tools">
        <span className="app-search" aria-hidden="true">Search artists</span>
        <button className="app-reset" type="button" onClick={onReset}>Reset</button>
        <span className="app-avatar" aria-hidden="true">You</span>
      </span>
    </div>
  );
}

function DemoMedia({ step }: { step: Step }) {
  return (
    <div className="app-media media">
      <img className="m-a" src={step.img} alt={step.imgAlt} />
      <div className="app-media-top"><span className="chip glass">Flagship project</span></div>
      <div className="app-media-cap"><span className="app-k">Cozal</span><b>Live Run</b><span className="app-k2">Rehearsals, the live set and the film</span></div>
    </div>
  );
}

function DemoBody({ demo }: { demo: DemoState }) {
  const label = ROLES.find((item) => item.id === demo.role)?.label;
  return (
    <div className="app-body">
      <div className="app-body-head">
        <div className="prog" aria-hidden="true">
          <i className="on" /><i className={demo.step >= 1 ? "on" : ""} /><i className={demo.step >= 2 ? "on" : ""} />
        </div>
        <p className="label muted app-role">Step {demo.step + 1} of 3 · {label}</p>
      </div>
      <h3 className="h3 app-title">{demo.current.title}</h3>
      <p className="app-text">{demo.current.body}</p>
      <DemoPicks demo={demo} />
      <div className="app-actions">
        <button className={`btn app-action ${demo.current.end ? "btn-primary" : "btn-ink"}`} type="button" disabled={!demo.ready} onClick={demo.advance}>{demo.current.action}</button>
        {demo.step > 0 && <button className="quiet app-back" type="button" onClick={() => demo.jump(demo.step - 1)}>Back</button>}
      </div>
      {/* Release link sits under the action so it is not read as the next step. */}
      <div className="app-row">
        <span className="row-thumb"><img src={demo.row[2]} alt="" /></span>
        <span className="row-text"><b>{demo.row[0]}</b><span className="small muted">{demo.row[1]}</span></span>
        <span className="row-chev" aria-hidden="true">›</span>
      </div>
    </div>
  );
}

function DemoPicks({ demo }: { demo: DemoState }) {
  if (!demo.current.picks) return null;
  return (
    <div className="app-picks">
      {demo.current.picks.map((item) => (
        <button key={item.name} type="button" className="app-pick" aria-pressed={demo.pick === item.name} onClick={() => demo.setPick(item.name)}>
          <b>{item.name}</b><span>{item.meta}</span>
        </button>
      ))}
    </div>
  );
}

function DemoSteps({ demo }: { demo: DemoState }) {
  return (
    <aside className="stage-side stage-right r">
      <p className="label side-kicker">Your steps</p>
      <ol className="steps">
        {STEPS[demo.role].map((item, i) => (
          <li key={item.side[0]} className={stepClass(i, demo.step)} onClick={() => demo.jump(i)}>
            <span><b>{item.side[0]}</b><span>{item.side[1]}</span></span>
          </li>
        ))}
      </ol>
      <p className="small muted side-foot">Pick a step to jump there.</p>
    </aside>
  );
}

function stepClass(index: number, step: number) {
  if (index === step) return "cur";
  if (index < step) return "done";
  return "";
}
