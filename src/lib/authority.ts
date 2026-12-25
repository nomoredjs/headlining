import type { Gig } from "./types";
import { fold } from "./axis-scores";

// Estimates Scene Authority for artists nobody has scored by hand. A ridge regression learns
// from the hand-scored artists each time it runs, so changing a hand score changes the rest.
// The signals follow the spec: who shares your lineups, how long you've played, and where.

export interface AuthoritySignals { years: number; venues: number; clubShare: number; company: number }
const KEYS = ["years", "venues", "clubShare", "company"] as const;
/** Pulls every weight toward zero, because there are few artists to learn from. */
const RIDGE = 4;
/** Lineup evidence at which company counts as much as the average of all hand scores. */
const COMPANY_HALF = 3;
const LOW = 50;
const HIGH = 97;

type AuthorityGig = Pick<Gig, "date" | "gig_type" | "venue_name" | "venue_city" | "co_artists">;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function authoritySignals(
  name: string, gigs: AuthorityGig[], today: string,
  ctx: { handScore: Map<string, number>; venueScore: (name: string, city: string | null) => number },
): AuthoritySignals | null {
  const played = gigs.filter((g) => g.date <= today);
  if (played.length < 20) return null;
  const clubs = played.filter((g) => g.gig_type === "club");
  // The first 2% is skipped: one early show filed under the wrong artist shouldn't add a decade.
  const dates = played.map((g) => g.date).sort();
  const start = Number(dates[Math.floor(dates.length * 0.02)].slice(0, 4));

  const typical = mean([...ctx.handScore.values()]);
  let [weight, total] = [COMPANY_HALF, COMPANY_HALF * typical];
  for (const g of played) {
    const others = [...new Set(g.co_artists.map(fold))].filter((n) => n !== fold(name));
    for (const n of others) {
      const score = ctx.handScore.get(n);
      if (score === undefined) continue;
      // Sharing a club night says far more than sharing a festival with 300 others.
      weight += 1 / (others.length + 1);
      total += score / (others.length + 1);
    }
  }
  return {
    years: Math.log(Number(today.slice(0, 4)) + 1 - start),
    venues: mean(clubs.map((g) => ctx.venueScore(g.venue_name, g.venue_city))) || 50,
    clubShare: clubs.length / played.length,
    company: total / weight,
  };
}

/** Solves a small symmetric system by Gauss-Jordan elimination. */
function solve(a: number[][], b: number[]): number[] {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m.length; j++) {
      if (j === i) continue;
      const f = m[j][i] / m[i][i];
      for (let k = i; k <= m.length; k++) m[j][k] -= f * m[i][k];
    }
  }
  return m.map((row, i) => row[m.length] / row[i]);
}

export function fitAuthority(known: { signals: AuthoritySignals; score: number }[]): (s: AuthoritySignals) => number {
  const centre = KEYS.map((k) => mean(known.map((x) => x.signals[k])));
  const spread = KEYS.map((k, i) => Math.sqrt(mean(known.map((x) => (x.signals[k] - centre[i]) ** 2))) || 1);
  const typical = mean(known.map((x) => x.score));
  const scale = (s: AuthoritySignals) => KEYS.map((k, i) => (s[k] - centre[i]) / spread[i]);
  const rows = known.map((x) => scale(x.signals));
  const weights = solve(
    KEYS.map((_, i) => KEYS.map((_, j) => rows.reduce((sum, r) => sum + r[i] * r[j], i === j ? RIDGE : 0))),
    KEYS.map((_, i) => rows.reduce((sum, r, n) => sum + r[i] * (known[n].score - typical), 0)));
  return (s) => {
    const x = scale(s);
    return Math.round(Math.min(HIGH, Math.max(LOW, weights.reduce((sum, w, i) => sum + w * x[i], typical))));
  };
}
