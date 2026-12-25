// Scores artists from their stored gigs, releases and audience numbers (formulas in
// src/lib/axis-scores.ts and authority.ts). Each run that changes something adds a row, so history builds up;
// a second run on the same day updates that day's row.
//   npx tsx --env-file=.env.local scripts/compute-scores.ts dom-dolla | --all [--dry-run]
import {
  calibrateAxes, collectSignals, fold, nextTrajectory, referenceLookup, sameAxes, scoreAxes,
  type AxisScores, type ScoringContext,
} from "../src/lib/axis-scores";
import { labelKey, sceneAuthority } from "../src/lib/authority";
import { b2bPartners } from "../src/lib/b2b";
import { computeOverall } from "../src/lib/scoring";
import { AXES, type Artist, type ArtistScore, type AudienceStat, type Gig, type Release } from "../src/lib/types";
import roster from "../data/seed/artists.json";
import b2bRecords from "../data/seed/b2bs.json";
import { getSupabase, getTargets, selectAll } from "./lib/supabase";

type ScoreRow = ArtistScore & { id: string };

const groupBy = <T extends { artist_id: string }>(rows: T[]): Map<string, T[]> => {
  const out = new Map<string, T[]>();
  for (const r of rows) out.set(r.artist_id, [...(out.get(r.artist_id) ?? []), r]);
  return out;
};

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const today = new Date().toISOString().slice(0, 10);
  const targets = await getTargets();
  // Even one artist is scored against everyone: the scale and the lineup graph need them all.
  const [artists, rows, venues, festivals, labels, releaseRows, audienceRows] = await Promise.all([
    selectAll<Artist>("artists"),
    selectAll<ScoreRow>("artist_scores"),
    selectAll<{ venue_name: string; score: number; city: string | null }>("venue_credibility", "*", {}, "venue_name"),
    selectAll<{ festival_name: string; score: number }>("festival_credibility", "*", {}, "festival_name"),
    selectAll<{ name: string; label_tier: string | null; owner_artist_id: string | null }>("labels"),
    selectAll<Release>("releases"),
    selectAll<AudienceStat>("audience_stats"),
  ]);
  if (!venues.length || !festivals.length) throw new Error("Reference tables are empty. Run npm run db:seed first.");

  const history = groupBy(rows);
  for (const list of history.values()) list.sort((a, b) => Date.parse(a.scored_at) - Date.parse(b.scored_at));
  const seedOf = (artistId: string) => history.get(artistId)?.find((r) => r.source === "seed");
  const fromFile = new Map(roster.map((a) => [a.slug, a]));

  const venueScore = referenceLookup(venues.map((v) => ({ ...v, name: v.venue_name })));
  const festivalScore = referenceLookup(festivals.map((f) => ({ ...f, name: f.festival_name })));
  const ctx: ScoringContext = { today, venueScore, festivalScore, tracked: new Set(artists.map((a) => fold(a.name))) };

  const releasesOf = groupBy(releaseRows);
  const audienceOf = groupBy(audienceRows);
  const everyone = [];
  for (const artist of artists) {
    const gigs = await selectAll<Gig>("gigs", "*", { artist_id: artist.id });
    const releases = releasesOf.get(artist.id) ?? [];
    const songkick = (audienceOf.get(artist.id) ?? []).filter((a) => a.songkick_followers)
      .sort((a, b) => b.date.localeCompare(a.date))[0]?.songkick_followers ?? null;
    const b2bs = b2bPartners(artist.name, gigs.filter((g) => g.date <= today), b2bRecords);
    const signals = collectSignals({ ...artist, songkick_followers: songkick, b2bs }, gigs, releases, ctx);
    const seed = seedOf(artist.id);
    everyone.push({
      artist: { ...artist, b2bs }, gigs, releases, signals, seed, slug: artist.slug,
      hand: seed?.scene_authority ?? fromFile.get(artist.slug)?.scores?.scene_authority,
      // The hand scores that set the scale. An inactive artist's describe a career that has stopped.
      reference: Boolean(seed) && signals.idle === 0,
      ownsLabel: labels.some((l) => l.owner_artist_id === artist.id),
    });
  }
  const scales = calibrateAxes(everyone.flatMap((e) => (e.reference ? [{ signals: e.signals, hand: e.seed! }] : [])));
  const authority = sceneAuthority(everyone,
    new Set(labels.flatMap((l) => (l.label_tier === "institution" ? [labelKey(l.name)] : []))), ctx);

  const seeds = everyone.flatMap((e) => e.seed ?? []);
  const middle = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const typical = Object.fromEntries(AXES.map((axis) => [axis, middle(seeds.map((s) => s[axis]))]));

  for (const { id, slug } of targets) {
    const { artist, gigs, signals, seed } = everyone.find((e) => e.artist.id === id)!;
    const past = history.get(id) ?? [];
    const latest = past.at(-1);
    const inactive = signals.idle > 0;
    const { scores, sources } = scoreAxes(signals, scales, seed ?? {}, typical);
    if (authority.has(artist.slug)) {
      scores.scene_authority = authority.get(artist.slug)!;
      sources.scene_authority = "computed";
    }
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

    const line = AXES.map((axis) => `${axis.slice(0, 4)} ${axes[axis]}${{ seed: "*", typical: "?", computed: "" }[sources[axis]!]}`).join("  ");
    console.log(`${slug.padEnd(22)} ${String(latest?.overall ?? "-").padStart(3)} -> ${overall}  ${line}${inactive ? "  INACTIVE" : ""}`);

    const unchanged = latest?.source === "computed" && sameAxes(latest, axes) && latest.trajectory === trajectory &&
      Boolean(latest.inactive) === inactive &&
      AXES.every((axis) => latest.axis_sources?.[axis] === sources[axis]);
    if (dryRun || unchanged) continue;

    const row = {
      artist_id: id, ...axes, axis_sources: sources, trajectory, inactive, note: latest?.note ?? fromFile.get(slug)?.note ?? null,
      source: "computed", scored_at: new Date().toISOString(),
    };
    const sameDay = latest?.source === "computed" && new Date(latest.scored_at).toISOString().slice(0, 10) === today;
    const table = getSupabase().from("artist_scores");
    const { error } = sameDay ? await table.update(row).eq("id", latest.id) : await table.insert(row);
    if (error) throw new Error(`${slug}: ${error.message}`);
  }
  console.log("* = hand score carried over, ? = no data, so the middle of the hand scores");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
