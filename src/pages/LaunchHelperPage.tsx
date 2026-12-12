/**
 * Four-step launch helper. The last step, tokenizing, is optional.
 * The progress pill is the step you are on, not a fake funding total.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { RHOZE_INITIATIVES } from "@/lib/rhoze-catalog";
import { ProgressPill, SelectPills, SpringStepper } from "@/components/motion/Tactile";

const STEPS = ["Initiative", "Story", "Budget", "Tokenize"] as const;

export default function LaunchHelperPage() {
  const [step, setStep] = useState(0);
  const [initiative, setInitiative] = useState(RHOZE_INITIATIVES[0].id);
  const [story, setStory] = useState("");
  const [budget, setBudget] = useState(25);
  const [tokenize, setTokenize] = useState(false);
  const chosen = RHOZE_INITIATIVES.find((item) => item.id === initiative) ?? RHOZE_INITIATIVES[0];

  return (
    <main className="mx-auto min-w-0 max-w-xl space-y-6 overflow-x-hidden pb-8">
      <header className="space-y-3">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Launch Helper</p>
        <h1 className="font-display text-3xl text-[#231F20]">Shape a Rhozeland project</h1>
        <ProgressPill value={((step + 1) / STEPS.length) * 100} label={STEPS[step]} />
      </header>

      <SelectPills
        value={String(step)}
        options={STEPS.map((label, index) => ({ id: String(index), label }))}
        onChange={(next) => setStep(Number(next))}
        layoutId="launch-helper-steps"
      />

      {step === 0 && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Start from a real Rhozeland initiative.</p>
          <div className="grid gap-2">
            {RHOZE_INITIATIVES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setInitiative(item.id)}
                className={`flex min-h-11 items-center gap-3 rounded-2xl border px-3 py-2 text-left ${
                  initiative === item.id ? "border-[#231F20] bg-white" : "border-black/10 bg-white/60"
                }`}
              >
                <img src={item.image} alt="" className="h-12 w-12 rounded-xl object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.kicker}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <label className="block space-y-2 text-sm">
          <span className="font-medium">What is moving on {chosen.title}?</span>
          <textarea
            value={story}
            onChange={(event) => setStory(event.target.value)}
            rows={5}
            className="w-full rounded-2xl border border-black/10 bg-white p-3 text-sm"
            placeholder="A few lines about the work itself."
          />
        </label>
      )}

      {step === 2 && (
        <div className="space-y-3 rounded-3xl border border-black/10 bg-white p-4">
          <p className="text-sm font-medium">Backing amount, CAD</p>
          <SpringStepper value={budget} min={5} max={500} step={5} onChange={setBudget} label="budget" />
          <ProgressPill value={Math.min(100, (budget / 500) * 100)} label="Budget set" />
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 rounded-3xl border border-black/10 bg-white p-4">
          <div>
            <p className="text-sm font-medium">Tokenize this project (Optional)</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Leave this off and {chosen.title} stays a project with no coin. DevNet only, and RhozeOS does not launch a coin for you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTokenize((value) => !value)}
            className={`min-h-11 rounded-full px-4 text-sm font-medium ${
              tokenize ? "bg-[#231F20] text-white" : "border border-black/10 bg-white"
            }`}
            aria-pressed={tokenize}
          >
            {tokenize ? "Token link on" : "Keep it off"}
          </button>
          <ProgressPill value={tokenize ? 100 : 25} label={tokenize ? "Optional coin linked" : "No coin"} />
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          className="min-h-11 flex-1 rounded-full border border-black/10 bg-white text-sm font-medium disabled:opacity-40"
          disabled={step === 0}
          onClick={() => setStep((value) => Math.max(0, value - 1))}
        >
          Back
        </button>
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            className="min-h-11 flex-1 rounded-full bg-[#231F20] text-sm font-medium text-white"
            onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))}
          >
            Next
          </button>
        ) : (
          <Link
            to="/projects"
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#231F20] text-sm font-medium text-white"
          >
            {story.trim() ? "Save to projects" : "See projects"}
          </Link>
        )}
      </div>
    </main>
  );
}
