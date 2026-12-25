import type { Axis, Trajectory } from "./types";

export const WEIGHTS: Record<Axis, number> = {
  scene_authority: 0.17,
  festival: 0.16,
  club: 0.14,
  streaming: 0.14,
  geographic: 0.12,
  connectivity: 0.1,
  social: 0.1,
  releases: 0.07,
};

export const AXIS_LABELS: Record<Axis, { full: string; chart: string; short: string }> = {
  festival: { full: "Festival", chart: "Festival", short: "Fest" },
  club: { full: "Club", chart: "Club", short: "Club" },
  social: { full: "Social", chart: "Social", short: "Soc" },
  streaming: { full: "Streaming", chart: "Streaming", short: "Strm" },
  releases: { full: "Releases", chart: "Releases", short: "Rel" },
  geographic: { full: "Geographic", chart: "Geo", short: "Geo" },
  connectivity: { full: "Connectivity", chart: "Connect.", short: "Con" },
  scene_authority: { full: "Scene Authority", chart: "Scene Auth", short: "Auth" },
};

/** Same rule as the compute_overall() trigger in supabase/schema.sql. */
export function computeOverall(axes: Record<Axis, number>, inactive = false): { raw: number; overall: number } {
  let sum = 0;
  for (const axis of Object.keys(WEIGHTS) as Axis[]) sum += axes[axis] * WEIGHTS[axis];
  // Trim float noise so x.5 rounds the way Postgres NUMERIC does.
  const raw = Math.round(Number(sum.toFixed(6)));
  // The floor protects specialists, not artists who have stopped playing.
  if (inactive) return { raw, overall: raw };
  const top = Object.values(axes).sort((a, b) => b - a);
  const top3 = (top[0] + top[1] + top[2]) / 3;
  if (top3 >= 90) return { raw, overall: Math.max(raw, 82) };
  if (top3 >= 85) return { raw, overall: Math.max(raw, 78) };
  return { raw, overall: raw };
}

export interface Tier { label: string; color: string; min: number }

export const TIERS: Tier[] = [
  { label: "ICONIC", color: "#FFD600", min: 95 },
  { label: "ELITE", color: "#FF3D00", min: 90 },
  { label: "ESTABLISHED", color: "#AA00FF", min: 85 },
  { label: "PROVEN", color: "#448AFF", min: 80 },
  { label: "BUILDING", color: "#00E676", min: 70 },
  { label: "EMERGING", color: "#888888", min: 0 },
];

export const getTier = (overall: number): Tier =>
  TIERS.find((t) => overall >= t.min) ?? TIERS[TIERS.length - 1];

/** Tiers describe a working career, so an inactive artist gets none. */
export const tierOf = ({ overall, inactive }: { overall: number; inactive?: boolean }): Tier =>
  inactive ? { label: "INACTIVE", color: "#888888", min: 0 } : getTier(overall);

export const TRAJECTORIES: Record<Trajectory, { icon: string; color: string }> = {
  LEGACY: { icon: "🏛️", color: "#FFD600" },
  SURGING: { icon: "📈", color: "#00E5FF" },
  RISING: { icon: "🔥", color: "#FF6B3D" },
  STEADY: { icon: "➡️", color: "#888888" },
  BREAKOUT: { icon: "⚡", color: "#AA00FF" },
};
