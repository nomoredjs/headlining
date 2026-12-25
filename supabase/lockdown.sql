-- Run before going public. Everyone can read, only the service role can write.
-- Afterwards the scripts need SUPABASE_SERVICE_ROLE_KEY in .env.local.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['artists','artist_scores','gigs','releases','artist_connections',
    'venues','labels','label_roster','crews','crew_members','festivals','festival_lineups',
    'venue_credibility','festival_credibility','audience_stats','top_tracks']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "public read" ON %I', t);
    EXECUTE format('CREATE POLICY "public read" ON %I FOR SELECT USING (true)', t);
  END LOOP;
END $$;
