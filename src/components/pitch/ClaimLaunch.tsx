/**
 * Welcoming handoff from rhozeland.com into RhozeOS.
 * URL params paint the page immediately. A published row fills anything missing.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { useAuthGate } from "@/components/AuthGateDialog";
import { formatCad } from "@/lib/backer-format";
import { CadSolLine } from "@/components/trust/LiveRate";
import {
  loadRhozelandRecord,
  mergeHandoff,
  type HandoffDraft,
} from "@/lib/rhozeland-handoff";

const Row = ({ label, value }: { label: string; value: string | null }) => (
  <div className="border-t border-[#231F20]/10 py-3">
    <dt className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">{label}</dt>
    <dd className="mt-1 text-base font-light leading-relaxed text-[#231F20]">{value || "Not included in the handoff"}</dd>
  </div>
);

const ClaimLaunch = ({ draft }: { draft: HandoffDraft }) => {
  const navigate = useNavigate();
  const { requireAuth } = useAuthGate();
  const [held, setHeld] = useState(false);
  const record = useQuery({
    queryKey: ["rhozeland-handoff", draft.id],
    enabled: !!draft.id,
    retry: false,
    queryFn: () => loadRhozelandRecord(draft.id!),
  });
  const view = mergeHandoff(draft, record.data ?? null);

  const launch = () => {
    if (!requireAuth("Sign in to claim this project")) return;
    if (view.pitchPath) {
      navigate(view.pitchPath);
      return;
    }
    setHeld(true);
  };

  return (
    <article className="relative">
      <div aria-hidden className="pointer-events-none absolute -left-16 -top-10 h-48 w-48 rounded-full bg-[#F24CAE]/35 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-10 top-24 h-40 w-40 rounded-full bg-[#7CD5F0]/45 blur-3xl" />
      <p className="relative text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/55">From rhozeland.com · Part 1 to Part 2</p>
      <h1 className="relative mt-3 max-w-3xl text-4xl font-medium tracking-tight text-[#231F20] sm:text-5xl">
        Claim & launch your project in RhozeOS
      </h1>
      <p className="relative mt-4 max-w-2xl text-base font-light leading-relaxed text-[#231F20]/75">
        Rhozeland sent this project across. Review the details, then open it in the Pitch Room.
        Traditional backing and optional Solana proof live here. The creative house portfolio stays on{" "}
        <a href="https://www.rhozeland.com" className="underline decoration-[#F24CAE] underline-offset-4">rhozeland.com</a>.
      </p>
      <div className="relative mt-4">
        <span className="inline-flex min-h-11 items-center rounded-full bg-[#FAE704] px-4 text-xs font-medium text-[#231F20]">Solana · DevNet Pre-Audit</span>
      </div>

      <div className="relative mt-8 grid items-start gap-6 lg:grid-cols-[1.1fr_.9fr]">
        {view.cover ? (
          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute -inset-4 -z-10 rounded-[2rem] opacity-80 blur-2xl" style={{ background: "radial-gradient(circle at 20% 20%, #F24CAE, transparent 60%), radial-gradient(circle at 80% 80%, #7CD5F0, transparent 58%)" }} />
            <img src={view.cover} alt="" className="aspect-[4/5] w-full rounded-[1.7rem] object-cover shadow-[0_30px_70px_-36px_rgba(35,31,32,.65)]" />
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-[1.7rem] rz-liquid p-8">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_100%_0%,#F24CAE55,transparent_60%),radial-gradient(70%_50%_at_0%_100%,#7CD5F066,transparent_60%)]" />
            <p className="relative text-sm font-light text-[#231F20]/70">No cover came with the handoff. The project details are on the right.</p>
          </div>
        )}

        <div className="rounded-[1.7rem] rz-liquid p-5 sm:p-6">
          <p className="text-sm font-light text-[#231F20]/70">
            {record.isFetching
              ? "Checking RhozeOS for this project."
              : view.fromRecord
                ? "This matches a project already in RhozeOS."
                : "These details came from the rhozeland.com link."}
          </p>
          <dl className="mt-3">
            <Row label="Project" value={view.title} />
            <Row label="Creator" value={view.creator} />
            <Row label="Pitch" value={view.pitch} />
            <Row label="Goal" value={view.goalCad != null ? formatCad(view.goalCad) : null} />
            {view.goalCad != null && view.goalCad > 0 && (
              <div className="border-t border-[#231F20]/10 py-3">
                <CadSolLine amountCad={view.goalCad} />
              </div>
            )}
            <Row label="Slug" value={view.slug} />
          </dl>
          <button
            type="button"
            onClick={launch}
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white"
          >
            Claim & launch your project
          </button>
          {held && (
            <p role="status" className="mt-3 text-sm font-light text-[#231F20]/75">
              You're signed in. These details stay on this screen until rhozeland.com publishes the handoff.
            </p>
          )}
          <Link to="/pitch" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[#231F20]/70">
            Browse the Pitch Room <ArrowUpRight className="ml-1 h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
};

export default ClaimLaunch;
