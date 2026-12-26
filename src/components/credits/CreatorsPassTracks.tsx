/**
 * Creator's Pass tracks on `/credits`.
 *
 * Defaults to the signed-in account type. Anyone can preview the other
 * three tracks; progress fills only on the viewer's own track, from their
 * own rows. Ink, white, and the iridescent accent.
 */
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight, Briefcase, Building2, Heart, Lock, Sparkles, LineChart,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCreatorsPass } from "@/hooks/useCreatorsPass";
import {
  PASS_TRACKS,
  PUBLIC_PASS_TRACKS,
  emptySignals,
  evaluateTrack,
  parsePassTrack,
  verificationProgressLabel,
  type PassTrackId,
} from "@/lib/creators-pass";
import { cn } from "@/lib/utils";

const INK = "#231F20";
const MIST = "#F4F6F7";
const ACCENT_EDGE = "#C4B5FD";

const TRACK_ICON = {
  supporter: Heart,
  creator: Sparkles,
  brand: Building2,
  investor: LineChart,
} as const;

const CreatorsPassTracks = () => {
  const { user } = useAuth();
  const pass = useCreatorsPass();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = parsePassTrack(searchParams.get("track"));
  const accountTrack = pass.data?.track ?? null;
  const ownTrack = accountTrack === "investor" ? "supporter" : accountTrack;
  const shown: PassTrackId = requested ?? ownTrack ?? "supporter";
  const waiting = !!user && pass.isLoading && !requested && !pass.data;
  const live = !!pass.data && shown === pass.data.track && !pass.isError;
  const evaluation = evaluateTrack(shown, pass.data?.signals ?? emptySignals(), live);
  const track = PUBLIC_PASS_TRACKS.find((item) => item.id === shown) ?? PUBLIC_PASS_TRACKS[0];
  const earnedBadges = evaluation.badges.filter((badge) => badge.earned).length;

  const selectTrack = (id: PassTrackId) => {
    const next = new URLSearchParams(searchParams);
    next.set("track", id);
    setSearchParams(next, { replace: true });
  };

  return (
    <section
      id="creators-pass-tracks"
      data-track={shown}
      data-live={live ? "true" : "false"}
      className="rounded-2xl border p-4 sm:p-6 space-y-5"
      style={{ background: "#FFFFFF", borderColor: "rgba(35,31,32,0.12)", color: INK }}
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: INK }}>
            Creator's Pass
          </p>
          <h2 className="font-display text-2xl sm:text-[1.75rem] leading-tight mt-1" style={{ color: INK }}>
            {waiting ? "Loading your track" : track.label}
          </h2>
          <p className="text-sm mt-1.5 leading-relaxed" style={{ color: "rgba(35,31,32,0.78)" }}>
            {waiting
              ? "Checking your account type. You can still open any track once it loads."
              : track.summary}
          </p>
        </div>
        {live && (
          <div className="shrink-0 rounded-xl px-4 py-3 min-w-[10.5rem]" style={{ background: MIST }}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "rgba(35,31,32,0.7)" }}>
              Pass points
            </p>
            <p className="font-display text-2xl tabular-nums leading-none mt-1" style={{ color: INK }}>
              {evaluation.earnedPoints}
              <span className="text-sm font-sans font-medium" style={{ color: "rgba(35,31,32,0.65)" }}>
                {" "}/ {evaluation.totalPoints}
              </span>
            </p>
          </div>
        )}
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2" role="tablist" aria-label="Creator's Pass tracks">
        {PUBLIC_PASS_TRACKS.map((item) => {
          const Icon = TRACK_ICON[item.id];
          const selected = item.id === shown;
          const yours = accountTrack === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => selectTrack(item.id)}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left transition-colors min-h-11",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
                selected && "rhoze-gradient",
              )}
              style={{
                background: selected ? undefined : "#FFFFFF",
                borderColor: selected ? ACCENT_EDGE : "rgba(35,31,32,0.16)",
                color: INK,
                outlineColor: INK,
              }}
            >
              <span className="flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="text-sm font-semibold leading-tight">{item.label}</span>
              </span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: selected ? INK : "rgba(35,31,32,0.78)" }}>
                {yours ? "Your track" : item.eyebrow}
              </span>
            </button>
          );
        })}
      </div>

      {pass.isError && (
        <p className="text-sm rounded-lg px-3 py-2" style={{ background: MIST, color: INK }}>
          Your progress didn't load. The track list is still here, and nothing was changed on your account.
        </p>
      )}

      {!user && (
        <p className="text-sm leading-relaxed" style={{ color: "rgba(35,31,32,0.78)" }}>
          Preview all four tracks.{" "}
          <Link to="/auth" className="font-semibold underline underline-offset-2" style={{ color: INK }}>
            Sign in
          </Link>{" "}
          and this pass opens on your account type.
        </p>
      )}

      {user && pass.data && pass.data.track === null && !waiting && (
        <p className="text-sm leading-relaxed rounded-lg px-3 py-2" style={{ background: MIST, color: INK }}>
          Your account type isn't set yet, so nothing is scored. This is a preview of {track.label}.
        </p>
      )}

      {user && accountTrack && !live && !waiting && (
        <p className="text-sm leading-relaxed rounded-lg px-3 py-2" style={{ background: MIST, color: INK }}>
          Previewing {track.label}. Points and badges on this pass stay on your{" "}
          {PASS_TRACKS.find((item) => item.id === accountTrack)?.label} track.
        </p>
      )}

      {live && (
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: MIST }} aria-hidden>
          <div
            className="rhoze-gradient h-full"
            style={{
              width: `${evaluation.totalPoints ? Math.min(100, (evaluation.earnedPoints / evaluation.totalPoints) * 100) : 0}%`,
            }}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.8fr)] gap-4">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold" style={{ color: INK }}>Ways to earn</h3>
          {waiting ? (
            <div className="space-y-2" aria-hidden>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: MIST }} />
              ))}
            </div>
          ) : (
            <ul className="space-y-2">
              {evaluation.actions.map((row) => {
                const pct = row.target > 0 ? Math.min(100, (row.current / row.target) * 100) : 0;
                const status = row.action.signal === "verification" && live
                  ? verificationProgressLabel(row.current)
                  : null;
                return (
                  <li
                    key={row.action.id}
                    className="rounded-xl border px-3 py-3"
                    style={{ borderColor: "rgba(35,31,32,0.12)", background: "#FFFFFF" }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-snug" style={{ color: INK }}>{row.action.label}</p>
                        <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "rgba(35,31,32,0.72)" }}>
                          {row.action.description}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {row.action.tracked && row.action.points > 0 ? (
                          <p className="text-sm font-semibold tabular-nums" style={{ color: INK }}>
                            +{row.action.points}
                            <span className="text-[10px] font-medium block" style={{ color: "rgba(35,31,32,0.78)" }}>
                              {row.action.mode === "per_unit" && row.action.cap > 1 ? "$RHOZE each" : "$RHOZE"}
                            </span>
                          </p>
                        ) : (
                          <p className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "rgba(35,31,32,0.78)" }}>
                            Browse
                          </p>
                        )}
                      </div>
                    </div>
                    {live && row.action.tracked && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <div
                          className="h-1.5 flex-1 rounded-full overflow-hidden"
                          style={{ background: MIST }}
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={row.target}
                          aria-valuenow={row.current}
                          aria-label={row.action.label}
                        >
                          <div className={cn("h-full", !row.complete && "rhoze-gradient")} style={{ width: `${pct}%`, background: row.complete ? INK : undefined }} />
                        </div>
                        <span className="text-[11px] font-semibold tabular-nums shrink-0" style={{ color: INK }}>
                          {status ?? `${row.current}/${row.target}`}
                        </span>
                      </div>
                    )}
                    {!row.action.tracked && (
                      <p className="text-[11px] mt-2" style={{ color: "rgba(35,31,32,0.78)" }}>
                        Not stored on your pass, so it does not add points.
                      </p>
                    )}
                    <Link
                      to={row.action.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold mt-2 underline-offset-2 hover:underline"
                      style={{ color: INK }}
                    >
                      {row.action.cta}
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold flex items-center gap-1.5" style={{ color: INK }}>
              <Briefcase className="h-3.5 w-3.5" aria-hidden />
              Perks
            </h3>
            <ul className="space-y-2">
              {evaluation.perks.map((row) => (
                <li
                  key={row.perk.id}
                  className={cn("rounded-xl border px-3 py-3", row.unlocked && "rhoze-gradient")}
                  style={{
                    borderColor: row.unlocked ? ACCENT_EDGE : "rgba(35,31,32,0.12)",
                    background: row.unlocked ? undefined : MIST,
                  }}
                >
                  <p className="text-sm font-semibold flex items-center gap-1.5" style={{ color: INK }}>
                    {row.unlocked ? null : <Lock className="h-3 w-3 shrink-0" aria-hidden />}
                    {row.perk.label}
                  </p>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: "rgba(35,31,32,0.78)" }}>
                    {row.perk.description}
                  </p>
                  {!row.unlocked && live && (
                    <p className="text-[11px] font-semibold mt-1.5" style={{ color: INK }}>{row.lockedBecause}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold" style={{ color: INK }}>
              Achievement badges
              {live && (
                <span className="font-sans font-medium text-xs ml-1.5" style={{ color: "rgba(35,31,32,0.65)" }}>
                  {earnedBadges}/{evaluation.badges.length}
                </span>
              )}
            </h3>
            <ul className="grid grid-cols-2 gap-2">
              {evaluation.badges.map((row) => (
                <li
                  key={row.badge.id}
                  className={cn("rounded-xl border px-2.5 py-2.5", row.earned && "rhoze-gradient")}
                  style={{
                    background: row.earned ? undefined : "#FFFFFF",
                    borderColor: row.earned ? ACCENT_EDGE : "rgba(35,31,32,0.14)",
                  }}
                >
                  <p className="text-xs font-semibold leading-snug" style={{ color: INK }}>{row.badge.name}</p>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: "rgba(35,31,32,0.72)" }}>
                    {row.badge.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed" style={{ color: "rgba(35,31,32,0.78)" }}>
        Pass points use the same amounts as qualifying $RHOZE rewards. Credits still post through the reward gate after the activity is verified. Verification shown here is only your own status.
      </p>
    </section>
  );
};

export default CreatorsPassTracks;
