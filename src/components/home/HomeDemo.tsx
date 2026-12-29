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
    {
      side: ["Find a project", "See what Cozal is making."],
      title: "Cozal: Live Run",
      body: "Back the Live Run, pick a reward, and follow the rehearsals as they happen.",
      row: ["Holy Water", "Release", DEMO_MEDIA.cover],
      action: "See rewards",
      result: "Open a project to see the rewards.",
      img: DEMO_MEDIA.cyan,
      imgAlt: "Cozal seated on cyan",
    },
    {
      side: ["Pick a reward", "Front Row, Backstage or Producer Circle."],
      title: "Pick a reward",
      body: "These are the same CAD rewards listed on Cozal: Live Run.",
      row: ["Front Row", "CA$25", DEMO_MEDIA.cover],
      action: "Preview backing",
      result: "Choose a reward, then preview backing.",
      img: DEMO_MEDIA.cyan,
      imgAlt: "Cozal seated on cyan",
      picks: DEMO_REWARDS.map((item) => ({ name: item.name, meta: item.amount })),
    },
    {
      side: ["Follow the work", "Updates land after you back."],
      title: "Follow the work",
      body: "After you back, Cozal posts rehearsals and stills so you can follow the Live Run.",
      row: ["From the set", "New update", DEMO_MEDIA.wall],
      action: "Join the waitlist",
      result: "You previewed backing and following the work.",
      img: DEMO_MEDIA.wall,
      imgAlt: "Cozal against a stone wall",
      end: true,
    },
  ],
  brand: [
    {
      side: ["Meet the artist", "Start with the work."],
      title: "Meet Cozal",
      body: "A brand starts with the Live Run, then picks a package.",
      row: ["Sefra", "Selected work", DEMO_MEDIA.sefra],
      action: "See brand packages",
      result: "Start with the artist’s work.",
      img: DEMO_MEDIA.sefra,
      imgAlt: "Cozal in a patterned headscarf, Sefra portrait",
    },
    {
      side: ["Pick a package", "Presenting, Session or Content."],
      title: "Brand packages",
      body: "These are the same packages listed on the Cozal pitch. A request does not charge a card.",
      row: ["Presenting partner", "Custom quote", DEMO_MEDIA.sefra],
      action: "Preview this request",
      result: "Choose a package to preview the request.",
      img: DEMO_MEDIA.sefra,
      imgAlt: "Cozal in a patterned headscarf, Sefra portrait",
      picks: DEMO_PACKAGES.map((item) => ({ name: item.name, meta: "Custom quote" })),
    },
    {
      side: ["Send interest", "The artist can review it."],
      title: "Interest ready",
      body: "On the real pitch, this request goes to Cozal. This preview sends nothing.",
      row: ["Live Run", "Brand request", DEMO_MEDIA.sefra],
      action: "Join the waitlist",
      result: "You previewed a brand package.",
      img: DEMO_MEDIA.sefra,
      imgAlt: "Cozal in a patterned headscarf, Sefra portrait",
      end: true,
    },
  ],
  artist: [
    {
      side: ["Plan the project", "See the rewards fans can pick."],
      title: "Live Run plan",
      body: "Fans can pick Front Row, Backstage or Producer Circle, then follow the work.",
      row: ["Front Row", "CA$25", DEMO_MEDIA.cover],
      action: "See progress",
      result: "See where the project stands.",
      img: DEMO_MEDIA.cyan,
      imgAlt: "Cozal seated on cyan",
    },
    {
      side: ["Share an update", "Preview before it goes out."],
      title: "Share an update",
      body: "Give backers a look from the set so they can follow the work.",
      row: ["From the set", "Draft", DEMO_MEDIA.wall],
      action: "Post update",
      result: "Preview the post before it goes out.",
      img: DEMO_MEDIA.wall,
      imgAlt: "Cozal against a stone wall",
    },
    {
      side: ["Reach followers", "Fans see it after they back."],
      title: "Update posted",
      body: "Followers open the still and keep following the Live Run.",
      row: ["From the set", "Published", DEMO_MEDIA.wall],
      action: "Join the waitlist",
      result: "Switch to Fan to see the same update.",
      img: DEMO_MEDIA.wall,
      imgAlt: "Cozal against a stone wall",
      end: true,
    },
  ],
};

export function HomeDemo() {
  const [role, setRole] = useState<Role>("fan");
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const current = STEPS[role][step];
  const roleIndex = ROLES.findIndex((item) => item.id === role);
  const needsPick = !!current.picks;
  const ready = !needsPick || !!pick;

  const chooseRole = (next: Role) => {
    setRole(next);
    setStep(0);
    setPick(null);
  };

  const advance = () => {
    if (current.end) {
      document.getElementById("demo-waitlist")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!ready) return;
    setStep((value) => Math.min(2, value + 1));
    setPick(null);
  };

  const row = useMemo(() => {
    if (!pick || !current.picks) return current.row;
    const chosen = current.picks.find((item) => item.name === pick);
    if (!chosen) return current.row;
    return [chosen.name, chosen.meta, current.row[2]] as [string, string, string];
  }, [pick, current]);

  return (
    <section className="demo" id="demo">
      <div className="wrap">
        <div className="demo-head r">
          <h2 className="h2">Try Rhoze</h2>
          <p className="muted">Click through Cozal: Live Run the way a fan, a brand or an artist would.</p>
        </div>
        <div className="seg r" style={{ ["--i" as string]: 1 }} role="tablist" aria-label="See Rhoze as">
          <span className="seg-ind" aria-hidden="true" style={{ transform: `translateX(${roleIndex * 100}%)` }} />
          {ROLES.map((item) => (
            <button key={item.id} role="tab" type="button" aria-selected={role === item.id} onClick={() => chooseRole(item.id)}>{item.label}</button>
          ))}
        </div>
        <p className="small muted demo-note r" style={{ ["--i" as string]: 2 }}>Interactive preview. Nothing is sent or published.</p>

        <div className="stage r" style={{ ["--i" as string]: 3 }}>
          <div className="device" aria-live="polite">
            <div className="device-screen">
              <div className="app-top">
                <span className="app-brand"><img src="/rz/rhoze-mark.png" alt="" />Rhoze</span>
                <nav className="app-nav" aria-label="App sections"><span className="on">Discover</span><span>Following</span><span>Updates</span></nav>
                <span className="app-tools">
                  <span className="app-search" aria-hidden="true">Search artists</span>
                  <button className="app-reset" type="button" onClick={() => chooseRole("fan")}>Reset</button>
                  <span className="app-avatar" aria-hidden="true">You</span>
                </span>
              </div>
              <div className="app-main">
                <div className="app-media media">
                  <img className="m-a" src={current.img} alt={current.imgAlt} />
                  <div className="app-media-top"><span className="chip glass">Flagship project</span></div>
                  <div className="app-media-cap"><span className="app-k">Cozal</span><b>Live Run</b><span className="app-k2">Rehearsals, the live set and the film</span></div>
                </div>
                <div className="app-body">
                  <div className="app-body-head">
                    <div className="prog" aria-hidden="true">
                      <i className={step >= 0 ? "on" : ""} /><i className={step >= 1 ? "on" : ""} /><i className={step >= 2 ? "on" : ""} />
                    </div>
                    <p className="label muted app-role">Step {step + 1} of 3 · {ROLES.find((item) => item.id === role)?.label}</p>
                  </div>
                  <h3 className="h3 app-title">{current.title}</h3>
                  <p className="app-text">{current.body}</p>
                  {current.picks && (
                    <div className="app-picks">
                      {current.picks.map((item) => (
                        <button key={item.name} type="button" className="app-pick" aria-pressed={pick === item.name} onClick={() => setPick(item.name)}>
                          <b>{item.name}</b><span>{item.meta}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="app-row">
                    <span className="row-thumb"><img src={row[2]} alt="" /></span>
                    <span className="row-text"><b>{row[0]}</b><span className="small muted">{row[1]}</span></span>
                    <span className="row-chev" aria-hidden="true">›</span>
                  </div>
                  <div className="app-actions">
                    <button className={`btn app-action ${current.end ? "btn-primary" : "btn-ink"}`} type="button" disabled={!ready} onClick={advance}>{current.action}</button>
                    {step > 0 && <button className="quiet app-back" type="button" onClick={() => { setStep(step - 1); setPick(null); }}>Back</button>}
                  </div>
                </div>
              </div>
              <div className="app-tabs" aria-hidden="true"><span className="on">Discover</span><span>Following</span><span>Updates</span><span>You</span></div>
            </div>
          </div>
          <aside className="stage-side stage-right r">
            <p className="label side-kicker">Your steps</p>
            <ol className="steps">
              {STEPS[role].map((item, i) => (
                <li key={item.side[0]} className={i === step ? "cur" : i < step ? "done" : ""} onClick={() => { setStep(i); setPick(null); }}>
                  <span><b>{item.side[0]}</b><span>{item.side[1]}</span></span>
                </li>
              ))}
            </ol>
            <p className="small muted side-foot">Pick a step to jump there.</p>
          </aside>
        </div>
        <p className="result-text r" aria-live="polite">{current.result}</p>
        {current.end && (
          <div className="demo-end" id="demo-waitlist">
            <h3 className="h3">Want in early?</h3>
            <RzWaitlist id="e2" note={false} />
          </div>
        )}
      </div>
    </section>
  );
}
