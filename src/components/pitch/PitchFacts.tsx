/**
 * Shared pitch facts: goal progress and what backers get.
 * Used on Pitch Room cards and the pitch detail page.
 */
import { ProgressPill } from "@/components/motion/Tactile";
import { formatCad } from "@/lib/backer-format";
import { formatDeadline, progressPercent, rewardLabel, type PitchOffer } from "@/lib/pitch-intake";

export function PitchProgress({ raised, goal }: { raised: number; goal: number }) {
  if (!Number.isFinite(goal) || goal <= 0) return null;
  const pct = progressPercent(raised, goal);
  return (
    <ProgressPill
      value={pct}
      label={`${Math.round(pct)}%`}
      caption={`${formatCad(raised)} of ${formatCad(goal)}`}
    />
  );
}

export function BackerOffer({ offer, light = false }: { offer: PitchOffer; light?: boolean }) {
  const chip = light ? "rz-cover-chip" : "rounded-full bg-muted px-3 py-1 text-xs";
  const deadline = formatDeadline(offer.deadline);
  if (offer.rewards.length === 0 && !offer.note && !deadline && offer.files.length === 0 && !offer.categoryLabel) {
    return null;
  }
  return (
    <div className="space-y-2">
      <p className={light ? "rz-cover-meta" : "rz-desk-meta"}>What backers get</p>
      <div className="flex flex-wrap gap-1.5">
        {offer.categoryLabel && <span className={chip}>{offer.categoryLabel}</span>}
        {offer.rewards.map((reward) => (
          <span key={`${reward.key}-${reward.pct ?? "x"}`} className={chip}>{rewardLabel(reward)}</span>
        ))}
        {deadline && <span className={chip}>Deadline {deadline}</span>}
      </div>
      {offer.note && <p className={light ? "rz-cover-sub text-sm" : "text-sm text-muted-foreground"}>{offer.note}</p>}
      {offer.files.length > 0 && (
        <p className={light ? "rz-cover-sub text-xs" : "text-xs text-muted-foreground"}>
          Files: {offer.files.join(", ")}
        </p>
      )}
    </div>
  );
}

export const DevNetBadge = () => (
  <span className="inline-flex min-h-11 items-center rounded-full rhoze-gradient px-4 text-xs font-medium text-[#231F20]">
    Solana · DevNet Pre-Audit
  </span>
);
