-- headlin.ing schema. Paste into the Supabase SQL editor and run.
-- Safe to run repeatedly, and safe on a database created by an earlier version:
-- tables are created if missing, then every later column is added if missing.

CREATE TABLE IF NOT EXISTS artists (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                      TEXT UNIQUE NOT NULL,
  name                      TEXT NOT NULL,
  real_name                 TEXT,
  origin                    TEXT,
  born                      TEXT,
  genres                    TEXT[] DEFAULT '{}',
  labels                    TEXT[] DEFAULT '{}',
  instagram                 TEXT,
  instagram_followers       INTEGER,
  spotify_monthly_listeners INTEGER,
  spotify_url               TEXT,
  soundcloud_url            TEXT,
  total_streams             BIGINT,
  djmag_2025_position       INTEGER,
  is_touring                BOOLEAN DEFAULT TRUE,
  bio                       TEXT,
  avatar_url                TEXT,
  created_at                TIMESTAMPTZ DEFAULT now(),
  updated_at                TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE artists ADD COLUMN IF NOT EXISTS ra_id          TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS songkick_id    TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS wikipedia_slug TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS spotify_id     TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS grammy         TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS aria           TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS label          TEXT;
ALTER TABLE artists ADD COLUMN IF NOT EXISTS soundcloud_followers INTEGER;

-- One row per artist per collection day. None of the sources publish history, so this is
-- the only place growth over time can come from.
CREATE TABLE IF NOT EXISTS audience_stats (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id            UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  date                 DATE NOT NULL,
  monthly_listeners    INTEGER,
  peak_listeners       INTEGER,
  total_streams        BIGINT,
  daily_streams        INTEGER,
  -- The day kworb.net last updated the stream counts.
  streams_as_of        DATE,
  soundcloud_followers INTEGER,
  songkick_followers   INTEGER,
  UNIQUE (artist_id, date)
);

-- Each artist's most streamed tracks as of the last run.
CREATE TABLE IF NOT EXISTS top_tracks (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id     UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL,
  spotify_id    TEXT NOT NULL,
  title         TEXT NOT NULL,
  streams       BIGINT NOT NULL,
  daily_streams INTEGER,
  -- Credited as a guest or remixer rather than as the lead artist.
  is_feature    BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (artist_id, position)
);

CREATE TABLE IF NOT EXISTS artist_scores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id       UUID REFERENCES artists(id) ON DELETE CASCADE,
  scored_at       TIMESTAMPTZ DEFAULT now(),
  festival        INTEGER CHECK (festival        BETWEEN 0 AND 100),
  club            INTEGER CHECK (club            BETWEEN 0 AND 100),
  social          INTEGER CHECK (social          BETWEEN 0 AND 100),
  streaming       INTEGER CHECK (streaming       BETWEEN 0 AND 100),
  releases        INTEGER CHECK (releases        BETWEEN 0 AND 100),
  geographic      INTEGER CHECK (geographic      BETWEEN 0 AND 100),
  connectivity    INTEGER CHECK (connectivity    BETWEEN 0 AND 100),
  scene_authority INTEGER CHECK (scene_authority BETWEEN 0 AND 100),
  overall         INTEGER,
  note            TEXT,
  UNIQUE (artist_id, scored_at)
);
ALTER TABLE artist_scores ADD COLUMN IF NOT EXISTS raw_overall  INTEGER;
-- SURGING | RISING | STEADY | LEGACY | BREAKOUT
ALTER TABLE artist_scores ADD COLUMN IF NOT EXISTS trajectory   TEXT;
-- 'seed' (hand-scored) or 'computed'
ALTER TABLE artist_scores ADD COLUMN IF NOT EXISTS source       TEXT DEFAULT 'seed';
-- per-axis provenance, e.g. {"festival":"computed","scene_authority":"seed"}
ALTER TABLE artist_scores ADD COLUMN IF NOT EXISTS axis_sources JSONB DEFAULT '{}'::jsonb;

-- No shows in the 12 months before scoring and none announced.
ALTER TABLE artist_scores ADD COLUMN IF NOT EXISTS inactive     BOOLEAN NOT NULL DEFAULT FALSE;

-- Overall is a trigger, not a generated column, because of the floor rule:
-- top-3 axis average >= 90 can't drop below 82, >= 85 can't drop below 78.
-- The floor doesn't apply to inactive artists. Same rule as src/lib/scoring.ts.
CREATE OR REPLACE FUNCTION compute_overall() RETURNS TRIGGER AS $$
DECLARE
  raw  INTEGER;
  top3 NUMERIC;
BEGIN
  raw := ROUND(
    COALESCE(NEW.festival, 0)     * 0.16 + COALESCE(NEW.club, 0)            * 0.14 +
    COALESCE(NEW.streaming, 0)    * 0.14 + COALESCE(NEW.geographic, 0)      * 0.12 +
    COALESCE(NEW.connectivity, 0) * 0.10 + COALESCE(NEW.social, 0)          * 0.10 +
    COALESCE(NEW.releases, 0)     * 0.07 + COALESCE(NEW.scene_authority, 0) * 0.17);

  SELECT AVG(v) INTO top3 FROM (
    SELECT COALESCE(v, 0) AS v
    FROM UNNEST(ARRAY[NEW.festival, NEW.club, NEW.social, NEW.streaming, NEW.releases,
                      NEW.geographic, NEW.connectivity, NEW.scene_authority]) AS v
    ORDER BY COALESCE(v, 0) DESC LIMIT 3) t;

  NEW.raw_overall := raw;
  NEW.overall := CASE
    WHEN NEW.inactive THEN raw
    WHEN top3 >= 90 THEN GREATEST(raw, 82)
    WHEN top3 >= 85 THEN GREATEST(raw, 78)
    ELSE raw END;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_compute_overall ON artist_scores;
CREATE TRIGGER trg_compute_overall BEFORE INSERT OR UPDATE ON artist_scores
  FOR EACH ROW EXECUTE FUNCTION compute_overall();

CREATE TABLE IF NOT EXISTS gigs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id        UUID REFERENCES artists(id) ON DELETE CASCADE,
  venue_name       TEXT NOT NULL,
  venue_city       TEXT,
  venue_country    TEXT,
  venue_lat        DECIMAL(9,6),
  venue_lng        DECIMAL(9,6),
  date             DATE NOT NULL,
  date_end         DATE,
  event_name       TEXT,
  billing_position TEXT,
  gig_type         TEXT,
  is_sold_out      BOOLEAN DEFAULT FALSE,
  notable          TEXT,
  source           TEXT,
  created_at       TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS co_artists      TEXT[] DEFAULT '{}';
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS source_id       TEXT;
-- State or province, where the source gives one. Tells Portland, OR from Portland, ME.
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS venue_region    TEXT;
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS source_url      TEXT;
-- Where the artist sits in the source's published lineup order (1 = top).
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS lineup_position INTEGER;
ALTER TABLE gigs ADD COLUMN IF NOT EXISTS lineup_size     INTEGER;

-- Earlier versions had no unique key, so collapse exact repeats before adding it.
DELETE FROM gigs a USING gigs b
  WHERE a.ctid > b.ctid AND a.artist_id = b.artist_id
    AND a.date = b.date AND a.venue_name = b.venue_name;
CREATE UNIQUE INDEX IF NOT EXISTS gigs_artist_date_venue_key ON gigs (artist_id, date, venue_name);
CREATE INDEX IF NOT EXISTS idx_gigs_date     ON gigs (date);
CREATE INDEX IF NOT EXISTS idx_gigs_gig_type ON gigs (gig_type);

CREATE TABLE IF NOT EXISTS releases (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id              UUID REFERENCES artists(id) ON DELETE CASCADE,
  title                  TEXT NOT NULL,
  release_type           TEXT,
  release_date           DATE,
  label                  TEXT,
  collaborators          TEXT[] DEFAULT '{}',
  spotify_streams        BIGINT,
  beatport_peak_position INTEGER,
  beatport_genre         TEXT,
  aria_chart_position    INTEGER,
  is_award_nominated     BOOLEAN DEFAULT FALSE,
  awards                 TEXT[] DEFAULT '{}',
  notable                TEXT,
  created_at             TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE releases ADD COLUMN IF NOT EXISTS source          TEXT;
-- Wikipedia tables usually give only a year, so it gets its own column.
ALTER TABLE releases ADD COLUMN IF NOT EXISTS release_year    INTEGER;
-- Peak per chart, e.g. {"AUS": 12, "US Dance": 3}
ALTER TABLE releases ADD COLUMN IF NOT EXISTS chart_positions JSONB DEFAULT '{}'::jsonb;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS certifications  TEXT[] DEFAULT '{}';
DELETE FROM releases a USING releases b
  WHERE a.ctid > b.ctid AND a.artist_id = b.artist_id AND a.title = b.title;
CREATE UNIQUE INDEX IF NOT EXISTS releases_artist_title_key ON releases (artist_id, title);

CREATE TABLE IF NOT EXISTS artist_connections (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_a        UUID REFERENCES artists(id) ON DELETE CASCADE,
  artist_b        UUID REFERENCES artists(id) ON DELETE CASCADE,
  connection_type TEXT,
  count           INTEGER DEFAULT 1,
  details         JSONB,
  UNIQUE (artist_a, artist_b, connection_type)
);

CREATE TABLE IF NOT EXISTS venues (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  city              TEXT,
  country           TEXT,
  lat               DECIMAL(9,6),
  lng               DECIMAL(9,6),
  venue_type        TEXT,
  capacity          INTEGER,
  credibility_score INTEGER,
  notable           TEXT
);

CREATE TABLE IF NOT EXISTS labels (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  slug              TEXT UNIQUE,
  owner_artist_id   UUID REFERENCES artists(id),
  label_tier        TEXT,
  credibility_score INTEGER,
  genres            TEXT[] DEFAULT '{}',
  founded_year      INTEGER,
  discogs_url       TEXT,
  bandcamp_url      TEXT,
  beatport_url      TEXT,
  created_at        TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE labels ADD COLUMN IF NOT EXISTS owner_name TEXT;
ALTER TABLE labels ADD COLUMN IF NOT EXISTS based_in   TEXT;
ALTER TABLE labels ADD COLUMN IF NOT EXISTS info_url   TEXT;

CREATE TABLE IF NOT EXISTS label_roster (
  label_id      UUID REFERENCES labels(id)  ON DELETE CASCADE,
  artist_id     UUID REFERENCES artists(id) ON DELETE CASCADE,
  relationship  TEXT,
  release_count INTEGER DEFAULT 1,
  PRIMARY KEY (label_id, artist_id)
);

CREATE TABLE IF NOT EXISTS crews (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              TEXT NOT NULL,
  slug              TEXT UNIQUE,
  label_id          UUID REFERENCES labels(id),
  crew_type         TEXT,
  description       TEXT,
  credibility_score INTEGER,
  created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crew_members (
  crew_id     UUID REFERENCES crews(id)   ON DELETE CASCADE,
  artist_id   UUID REFERENCES artists(id) ON DELETE CASCADE,
  role        TEXT,
  joined_year INTEGER,
  PRIMARY KEY (crew_id, artist_id)
);

CREATE TABLE IF NOT EXISTS festivals (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  slug       TEXT UNIQUE,
  city       TEXT,
  country    TEXT,
  year       INTEGER,
  date_start DATE,
  date_end   DATE,
  tier       TEXT,
  genres     TEXT[] DEFAULT '{}',
  capacity   INTEGER
);

CREATE TABLE IF NOT EXISTS festival_lineups (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  festival_id      UUID REFERENCES festivals(id) ON DELETE CASCADE,
  artist_id        UUID REFERENCES artists(id)   ON DELETE CASCADE,
  billing_position TEXT,
  stage            TEXT,
  day              DATE,
  set_time         TEXT,
  source           TEXT,
  UNIQUE (festival_id, artist_id)
);

CREATE TABLE IF NOT EXISTS venue_credibility (
  venue_name TEXT PRIMARY KEY,
  score      INTEGER CHECK (score BETWEEN 0 AND 100),
  city       TEXT,
  country    TEXT
);

CREATE TABLE IF NOT EXISTS festival_credibility (
  festival_name TEXT PRIMARY KEY,
  score         INTEGER CHECK (score BETWEEN 0 AND 100),
  country       TEXT
);

-- RLS is off while building, per CLAUDE.md. Run supabase/lockdown.sql before
-- deploying publicly: with RLS off, anyone holding the anon key can write.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['artists','artist_scores','gigs','releases','artist_connections',
    'venues','labels','label_roster','crews','crew_members','festivals','festival_lineups',
    'venue_credibility','festival_credibility']
  LOOP EXECUTE format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY', t); END LOOP;
END $$;

-- Supabase's API layer caches the schema; without this new columns 404 for a while.
NOTIFY pgrst, 'reload schema';
