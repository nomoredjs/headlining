# headlin.ing

Basketball-Reference for electronic music: every gig, festival and release for 75 DJs, scored on eight axes.

## Run it

Needs Node 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. A fresh clone shows the 35 original artists with their starting scores and no gigs. For the full site without a database, unzip the data bundle into this folder (it fills `data/snapshot`) and restart.

The bundle isn't in git: this repo is public and the gig data belongs to Songkick.

## Connect Supabase

1. Open the Supabase SQL editor, paste in `supabase/schema.sql` and run it. It is safe on a new project and on one set up by an earlier version.
2. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.
3. With the data bundle in place, load it, then the labels and lookup tables:

   ```bash
   npm run db:load -- --replace
   npm run db:seed
   ```

   `--replace` deletes the existing gigs and releases for these artists first. Leave it off to keep them.

## Refresh the data

```bash
npm run pipeline -- dom-dolla    # one artist
npm run pipeline -- --all        # everyone, takes over an hour
npm run db:export                # update data/snapshot from the database
```

To add an artist, add an entry to `data/seed/artists.json`, then run `npm run db:seed` and the pipeline for its slug. The Songkick ID is looked up for you. If the name is ambiguous the lookup refuses to guess, and you can set `songkick_id` in the entry yourself. For streaming numbers, add its Spotify ID and SoundCloud name to `data/streaming-accounts.json`. Hand scores are optional: set `scores` to `null` and everything is computed.

| Data | Source |
| --- | --- |
| Gigs, venues, coordinates, lineups | Songkick |
| Ibiza residencies Songkick misses | The clubs' published dates, kept by hand in `data/seed/residencies.json` |
| Extra upcoming US and Canadian shows | 19hz.info |
| Biography, awards, discography | Wikipedia |
| Monthly listeners, streams, top tracks | kworb.net, or the public Spotify page for artists it doesn't list |
| Followers | SoundCloud, Songkick |
| Instagram followers | Search engine listings, rounded, kept by hand in `data/seed/instagram.json` |
| Back-to-back sets | Festival lineups and press, kept by hand with a link each in `data/seed/b2bs.json` |
| DJ Mag rank | Hand-entered in `data/seed/artists.json` |
| Scene Authority | Lineups, back-to-back partners, career length, clubs and labels (`src/lib/authority.ts`), averaged with a hand score from the same file where there is one |

Scrapers wait two seconds between requests to a site and stop if it refuses them. Resident Advisor, Concert Archives, Beatport and Instagram all refuse automated access, so no script fetches them. The two hand-kept files don't refresh themselves: edit them, then run `npm run db:seed` and `npm run scores`.

## Deploy

1. Import the repo into Vercel and add the two Supabase variables from `.env.local`.
2. Run `supabase/lockdown.sql` in the SQL editor. Until you do, anyone with the anon key can edit your data.
3. For weekly refreshes, add `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as GitHub Actions secrets. The job is in `.github/workflows/refresh-data.yml` and only runs from the default branch.

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
