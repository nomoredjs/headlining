import { TRAJECTORIES, getTier } from "@/lib/scoring";
import type { Trajectory } from "@/lib/types";

/** The brand purple is 3.9:1 on black, too low for small text, so text uses a lighter step. */
export const ink = (color: string) => (color === "#AA00FF" ? "#C966FF" : color);

const BASE =
  "inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none";

export function TierBadge({ overall }: { overall: number }) {
  const { label, color } = getTier(overall);
  return (
    <span
      className={`${BASE} border tracking-[0.08em]`}
      style={{ color: ink(color), borderColor: `${color}66` }}
    >
      {label}
    </span>
  );
}

export function TrajectoryBadge({ trajectory }: { trajectory: Trajectory | null }) {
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
