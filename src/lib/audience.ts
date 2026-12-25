import type { AudienceStat } from "./types";

export type AudienceMetric = "monthly_listeners" | "soundcloud_followers" | "songkick_followers";

export interface Growth { change: number; since: string }

const DAY = 86_400_000;

/**
 * Change against the stored day closest to 30 days before the latest one. Null until there are
 * two readings at least a week apart, since shorter gaps are mostly noise.
 */
export function growth(history: AudienceStat[], metric: AudienceMetric): Growth | null {
  const known = history.filter((h) => h[metric] !== null);
  const last = known.at(-1);
  if (!last) return null;
  const age = (h: AudienceStat) => (Date.parse(last.date) - Date.parse(h.date)) / DAY;
  const base = known.filter((h) => age(h) >= 7).sort((a, b) => Math.abs(age(a) - 30) - Math.abs(age(b) - 30))[0];
  return base ? { change: last[metric]! - base[metric]!, since: base.date } : null;
}

/** Newest known value of every metric, so one failed source doesn't blank its number. */
export function latestAudience(history: AudienceStat[]): Partial<AudienceStat> {
  const out: Record<string, unknown> = {};
  for (const row of history) for (const [k, v] of Object.entries(row)) if (v !== null) out[k] = v;
  return out as Partial<AudienceStat>;
}
