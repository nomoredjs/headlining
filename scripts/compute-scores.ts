// Scores artists from their stored gigs, releases and audience numbers (curves in
// src/lib/axis-scores.ts). Each run that changes something adds a row, so history builds up;
// a second run on the same day updates that day's row.
//   npx tsx --env-file=.env.local scripts/compute-scores.ts dom-dolla | --all [--dry-run]
import {
  collectInputs, DEFAULT_FESTIVAL_SCORE, DEFAULT_VENUE_SCORE, fold, nextTrajectory, referenceLookup, sameAxes, scoreAxes,
  type AxisScores, type ScoringContext,
} from "../src/lib/axis-scores";
import { computeOverall } from "../src/lib/scoring";
import { AXES, type Artist, type ArtistScore, type Gig, type Release } from "../src/lib/types";
import { getSupabase, getTargets, selectAll } from "./lib/supabase";

type ScoreRow = ArtistScore & { id: string };

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const today = new Date().toISOString().slice(0, 10);
  const targets = await getTargets();
  const [artists, rows, venues, festivals] = await Promise.all([
    selectAll<Artist>("artists"),
    selectAll<ScoreRow>("artist_scores"),
    selectAll<{ venue_name: string; score: number; city: string | null }>("venue_credibility", "*", {}, "venue_name"),
    selectAll<{ festival_name: string; score: number }>("festival_credibility", "*", {}, "festival_name"),
  ]);
  if (!venues.length || !festivals.length) throw new Error("Reference tables are empty. Run npm run db:seed first.");

  const history = new Map<string, ScoreRow[]>();
  for (const r of rows) history.set(r.artist_id, [...(history.get(r.artist_id) ?? []), r]);
  for (const list of history.values()) list.sort((a, b) => Date.parse(a.scored_at) - Date.parse(b.scored_at));
  const seedOf = (artistId: string) => history.get(artistId)?.find((r) => r.source === "seed");

  // Co-artists are rated by their hand score so that one run can't feed into the next.
  const ratings = new Map(artists.map((a) => [fold(a.name), seedOf(a.id)?.overall ?? null]));
  const venueScore = referenceLookup(venues.map((v) => ({ ...v, name: v.venue_name })));
  const festivalScore = referenceLookup(festivals.map((f) => ({ ...f, name: f.festival_name })));
  const ctx: ScoringContext = {
    today,
    venueScore: (name, city) => venueScore(name, city) ?? DEFAULT_VENUE_SCORE,
    festivalScore: (name) => festivalScore(name) ?? DEFAULT_FESTIVAL_SCORE,
    ratingOf: (name) => ratings.get(fold(name)) ?? null,
  };

  for (const { id, slug } of targets) {
    const artist = artists.find((a) => a.id === id)!;
    const gigs = await selectAll<Gig>("gigs", "*", { artist_id: id });
    const releases = await selectAll<Release>("releases", "*", { artist_id: id });
    const past = history.get(id) ?? [];
    const latest = past.at(-1);

    const inputs = collectInputs(artist, gigs, releases, ctx);
    const inactive = inputs.idle > 0;
    const { scores, sources } = scoreAxes(inputs, {
      ...seedOf(id), ...(latest && { scene_authority: latest.scene_authority }),
    });
    const missing = AXES.filter((axis) => scores[axis] === undefined);
    if (missing.length) {
      console.log(`${slug}: skipped, no data and no hand score for ${missing.join(", ")}`);
      continue;
    }
    if (!Object.values(sources).includes("computed")) {
      console.log(`${slug}: skipped, nothing to compute from yet`);
      continue;
    }

    const axes = scores as AxisScores;
    const { overall } = computeOverall(axes, inactive);
    const firstGig = gigs.map((g) => g.date).sort()[0];
    const trajectory = nextTrajectory({
      overall, scene_authority: axes.scene_authority,
      yearsActive: firstGig ? Number(today.slice(0, 4)) - Number(firstGig.slice(0, 4)) : 0,
    }, past, today, latest?.trajectory ?? null);

    const line = AXES.map((axis) => `${axis.slice(0, 4)} ${axes[axis]}${sources[axis] === "seed" ? "*" : ""}`).join("  ");
    console.log(`${slug.padEnd(22)} ${String(latest?.overall ?? "-").padStart(3)} -> ${overall}  ${line}${inactive ? "  INACTIVE" : ""}`);

    const unchanged = latest?.source === "computed" && sameAxes(latest, axes) && latest.trajectory === trajectory &&
      Boolean(latest.inactive) === inactive &&
      AXES.every((axis) => latest.axis_sources?.[axis] === sources[axis]);
    if (dryRun || unchanged) continue;

    const row = {
      artist_id: id, ...axes, axis_sources: sources, trajectory, inactive, note: latest?.note ?? null,
      source: "computed", scored_at: new Date().toISOString(),
    };
    const sameDay = latest?.source === "computed" && new Date(latest.scored_at).toISOString().slice(0, 10) === today;
    const table = getSupabase().from("artist_scores");
    const { error } = sameDay ? await table.update(row).eq("id", latest.id) : await table.insert(row);
    if (error) throw new Error(`${slug}: ${error.message}`);
  }
  console.log("* = hand score carried over");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
