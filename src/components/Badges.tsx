import { TRAJECTORIES, tierOf } from "@/lib/scoring";
import type { ArtistScore } from "@/lib/types";

/** The brand purple is 3.9:1 on black, too low for small text, so text uses a lighter step. */
export const ink = (color: string) => (color === "#AA00FF" ? "#C966FF" : color);

const BASE =
  "inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none";

/** Left out for inactive artists. TrajectoryBadge says so instead. */
export function TierBadge({ score }: { score: ArtistScore }) {
  if (score.inactive) return null;
  const { label, color } = tierOf(score);
  return (
    <span
      className={`${BASE} border tracking-[0.08em]`}
      style={{ color: ink(color), borderColor: `${color}66` }}
    >
      {label}
    </span>
  );
}

/** An inactive artist isn't going anywhere, so that replaces the trajectory. */
export function TrajectoryBadge({ score: { trajectory, inactive } }: { score: ArtistScore }) {
  if (inactive) {
    return (
      <span title="No shows in the past 12 months and none announced"
        className={`${BASE} border border-border-light tracking-[0.05em] text-muted`}>
        INACTIVE
      </span>
    );
  }
  if (!trajectory) return null;
  const { icon, color } = TRAJECTORIES[trajectory];
  return (
    <span
      className={`${BASE} gap-1 border border-transparent tracking-[0.05em]`}
      style={{ color: ink(color), background: `${color}1F` }}
    >
      <span aria-hidden>{icon}</span>
      {trajectory}
    </span>
  );
}
