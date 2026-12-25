import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { promises as fs } from "node:fs";
import path from "node:path";
import { cache } from "react";
import seedRoster from "../../data/seed/artists.json";
import b2bs from "../../data/seed/b2bs.json";
import { computeOverall } from "./scoring";
import type { Artist, ArtistBundle, ArtistScore, Axis, AudienceStat, Gig, RankedArtist, Release, TopTrack } from "./types";

// Supabase when it is configured, otherwise the JSON snapshot in data/snapshot. A fresh
// clone has neither, so it shows the starting roster with its hand scores and no gigs.
// A configured but failing Supabase throws. It never falls back silently.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const dataSource: "supabase" | "snapshot" = url && key ? "supabase" : "snapshot";

let client: SupabaseClient | undefined;
const db = () => (client ??= createClient(url!, key!, { auth: { persistSession: false } }));

const PAGE = 1000; // Supabase caps a response at 1000 rows

async function selectAll<T>(table: string, order: string[], artistId?: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = db().from(table).select("*");
    if (artistId) query = query.eq("artist_id", artistId);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

const SNAPSHOT = path.join(process.cwd(), "data", "snapshot");

async function readSnapshot<T>(file: string, missing?: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(path.join(SNAPSHOT, file), "utf8")) as T;
  } catch (err) {
    if (missing !== undefined && (err as NodeJS.ErrnoException).code === "ENOENT") return missing;
    throw err;
  }
}

function rosterFromSeed(): [Artist[], ArtistScore[]] {
  const blank = {
    real_name: null, born: null, labels: [], label: null, instagram: null, instagram_followers: null,
    spotify_monthly_listeners: null, spotify_id: null, total_streams: null, soundcloud_followers: null,
    is_touring: null, grammy: null, aria: null, wikipedia_slug: null,
  };
  // Artists added without a full set of hand scores only appear once their data is in.
  const rated = seedRoster.flatMap((a) => (a.scores && "festival" in a.scores ? [{ ...a, scores: a.scores as Record<Axis, number> }] : []));
  return [
    rated.map(({ slug, name, origin, genres, djmag_2025_position, songkick_id }) =>
      ({ ...blank, id: slug, slug, name, origin, genres, djmag_2025_position, songkick_id })),
    rated.map((a) => {
      const { overall, raw } = computeOverall(a.scores);
      return {
        ...a.scores, artist_id: a.slug, scored_at: "1970-01-01", overall, raw_overall: raw,
        trajectory: a.trajectory as ArtistScore["trajectory"], note: a.note, source: "seed", axis_sources: null,
      };
    }),
  ];
}

export const getLeaderboard = cache(async (): Promise<RankedArtist[]> => {
  const [artists, scores] =
    dataSource === "supabase"
      ? await Promise.all([
          selectAll<Artist>("artists", ["slug"]),
          selectAll<ArtistScore>("artist_scores", ["scored_at", "id"]),
        ])
      : await Promise.all([readSnapshot<Artist[]>("artists.json", []), readSnapshot<ArtistScore[]>("scores.json", [])])
          .then((snapshot) => (snapshot[0].length ? snapshot : rosterFromSeed()));

  const latest = new Map<string, ArtistScore>();
  for (const s of scores) {
    const seen = latest.get(s.artist_id);
    if (!seen || Date.parse(s.scored_at) >= Date.parse(seen.scored_at)) latest.set(s.artist_id, s);
  }

  return artists
    .flatMap((a) => {
      const score = latest.get(a.id);
      return score ? [{ ...a, score, rank: 0 }] : [];
    })
    .sort((a, b) =>
      b.score.overall - a.score.overall ||
      (b.score.raw_overall ?? 0) - (a.score.raw_overall ?? 0) ||
      a.name.localeCompare(b.name))
    .map((a, i) => ({ ...a, rank: i + 1 }));
});

export const getArtistBundle = cache(async (slug: string): Promise<ArtistBundle | null> => {
  const leaderboard = await getLeaderboard();
  // Also guards the snapshot path below: only known slugs reach the filesystem.
  const artist = leaderboard.find((a) => a.slug === slug);
  if (!artist) return null;

  const [gigs, releases, audience, tracks] =
    dataSource === "supabase"
      ? await Promise.all([
          selectAll<Gig>("gigs", ["date", "id"], artist.id),
          selectAll<Release>("releases", ["title", "id"], artist.id),
          selectAll<AudienceStat>("audience_stats", ["date"], artist.id),
          selectAll<TopTrack>("top_tracks", ["position"], artist.id),
        ])
      : await Promise.all([
          readSnapshot<Gig[]>(`gigs/${artist.slug}.json`, []),
          readSnapshot<Release[]>(`releases/${artist.slug}.json`, []),
          readSnapshot<AudienceStat[]>("audience.json", []).then((rows) => rows.filter((r) => r.artist_id === artist.id)),
          readSnapshot<TopTrack[]>("tracks.json", []).then((rows) => rows.filter((r) => r.artist_id === artist.id)),
        ]);

  return { artist, gigs, releases, audience, tracks, b2bs, leaderboard };
});
