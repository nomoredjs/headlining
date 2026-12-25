import type { ArtistBundle } from "@/lib/types";

export interface Fact {
  label: string;
  a: number | null;
  b: number | null;
  prefix?: string;
  /** For chart positions, where 1 beats 100. */
  lowerWins?: boolean;
}

function gigFacts({ gigs }: ArtistBundle, today: string) {
  // No rows means the history has not been collected, which is not the same as zero shows.
  if (!gigs.length) return { played: null, thisYear: null, festivals: null, countries: null, upcoming: null };
  const played = gigs.filter((g) => g.date <= today);
  return {
    played: played.length,
    thisYear: played.filter((g) => g.date.startsWith(today.slice(0, 4))).length,
    festivals: played.filter((g) => g.gig_type === "festival").length,
    countries: new Set(played.flatMap((g) => g.venue_country ?? [])).size,
    upcoming: gigs.length - played.length,
  };
}

/** Rows where neither artist has a value are left out. */
export function keyFacts(a: ArtistBundle, b: ArtistBundle, today: string): Fact[] {
  const [ga, gb] = [gigFacts(a, today), gigFacts(b, today)];
  const facts: Fact[] = [
    { label: "Overall rank", a: a.artist.rank, b: b.artist.rank, prefix: "#", lowerWins: true },
    { label: "DJ Mag 2025", a: a.artist.djmag_2025_position, b: b.artist.djmag_2025_position, prefix: "#", lowerWins: true },
    { label: "Career gigs", a: ga.played, b: gb.played },
    { label: `Gigs in ${today.slice(0, 4)}`, a: ga.thisYear, b: gb.thisYear },
    { label: "Festival sets", a: ga.festivals, b: gb.festivals },
    { label: "Countries", a: ga.countries, b: gb.countries },
    { label: "Upcoming gigs", a: ga.upcoming, b: gb.upcoming },
    { label: "Releases", a: a.releases.length || null, b: b.releases.length || null },
    { label: "Spotify monthly", a: a.artist.spotify_monthly_listeners, b: b.artist.spotify_monthly_listeners },
    { label: "Total streams", a: a.artist.total_streams, b: b.artist.total_streams },
    { label: "Instagram", a: a.artist.instagram_followers, b: b.artist.instagram_followers },
  ];
  return facts.filter((f) => f.a !== null || f.b !== null);
}

/** Positive when A leads, negative when B leads, 0 when level or not comparable. */
export function lead({ a, b, lowerWins }: Pick<Fact, "a" | "b" | "lowerWins">): number {
  if (a === null || b === null) return 0;
  return lowerWins ? b - a : a - b;
}
