import type { B2bRecord } from "./b2b";

// Row shapes shared by the site and the scripts. Mirrors supabase/schema.sql.

export type Trajectory = "SURGING" | "RISING" | "STEADY" | "LEGACY" | "BREAKOUT";
export type GigType = "festival" | "arena" | "stadium" | "club";
export type Billing = "headliner" | "sub-headliner" | "mid-card" | "support" | "resident" | "b2b";

export interface Artist {
  id: string;
  slug: string;
  name: string;
  real_name: string | null;
  origin: string | null;
  born: string | null;
  genres: string[];
  labels: string[];
  label: string | null;
  instagram: string | null;
  instagram_followers: number | null;
  spotify_monthly_listeners: number | null;
  spotify_id: string | null;
  total_streams: number | null;
  soundcloud_followers: number | null;
  djmag_2025_position: number | null;
  is_touring: boolean | null;
  grammy: string | null;
  aria: string | null;
  songkick_id: string | null;
  wikipedia_slug: string | null;
}

export const AXES = [
  "festival", "club", "social", "streaming",
  "releases", "geographic", "connectivity", "scene_authority",
] as const;
export type Axis = (typeof AXES)[number];

/** seed: by hand. computed: from data. typical: no data, so the middle of the hand scores. */
export type AxisSource = "seed" | "computed" | "typical";

export interface ArtistScore extends Record<Axis, number> {
  artist_id: string;
  scored_at: string;
  overall: number;
  raw_overall: number | null;
  trajectory: Trajectory | null;
  /** No shows in the 12 months before scoring and none announced. Missing from older data. */
  inactive?: boolean;
  note: string | null;
  source: string | null;
  axis_sources: Partial<Record<Axis, AxisSource>> | null;
}

export interface Gig {
  id: string;
  artist_id: string;
  /** YYYY-MM-DD */
  date: string;
  date_end: string | null;
  venue_name: string;
  venue_city: string | null;
  /** State or province, for the countries where the source gives one. */
  venue_region: string | null;
  venue_country: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
  event_name: string | null;
  /** null means the source gives no usable lineup order. Never treat it as headliner. */
  billing_position: Billing | null;
  gig_type: GigType | null;
  is_sold_out: boolean | null;
  notable: string | null;
  co_artists: string[];
  lineup_position: number | null;
  lineup_size: number | null;
  source: string | null;
  source_url: string | null;
}

export interface Release {
  id: string;
  artist_id: string;
  title: string;
  release_type: string | null;
  release_date: string | null;
  release_year: number | null;
  label: string | null;
  collaborators: string[];
  chart_positions: Record<string, number> | null;
  certifications: string[];
  awards: string[];
  is_award_nominated: boolean | null;
  notable: string | null;
  source: string | null;
}

/** One collection day. Fields are null when that source had nothing for the artist. */
export interface AudienceStat {
  artist_id: string;
  /** YYYY-MM-DD */
  date: string;
  monthly_listeners: number | null;
  peak_listeners: number | null;
  /** Includes tracks where the artist is a guest. */
  total_streams: number | null;
  daily_streams: number | null;
  streams_as_of: string | null;
  soundcloud_followers: number | null;
  songkick_followers: number | null;
}

export interface TopTrack {
  artist_id: string;
  position: number;
  spotify_id: string;
  title: string;
  streams: number;
  daily_streams: number | null;
  is_feature: boolean;
}

/** An artist with their latest score. `rank` is 1-based by overall. */
export interface RankedArtist extends Artist {
  score: ArtistScore;
  rank: number;
}

export interface ArtistBundle {
  artist: RankedArtist;
  gigs: Gig[];
  releases: Release[];
  /** Oldest first. */
  audience: AudienceStat[];
  /** Most streamed first. */
  tracks: TopTrack[];
  /** Every known back-to-back set, of all artists. */
  b2bs: B2bRecord[];
  leaderboard: RankedArtist[];
}
