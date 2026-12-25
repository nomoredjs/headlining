"use client";

import { useMemo, useState } from "react";
import { ScoreBreakdown, ScoreDiff } from "@/components/ScoreBars";
import { ArtistRadar } from "@/components/charts/ArtistRadar";
import type { Profile, StatCard } from "@/lib/stats";
import type { AudienceStat, RankedArtist, TopTrack } from "@/lib/types";
import { Audience } from "./Audience";
import { TopCities } from "./TopCities";
import { TrajectoryChart } from "./TrajectoryChart";
import { WorldMap } from "./WorldMap";
import { CARD, Empty, Heading } from "./ui";

function Card({ label, value, sub, accent }: StatCard) {
  return (
    <li className={`${CARD} min-w-0 p-4 ${accent ? "border-accent/50 bg-accent/[0.06]" : ""}`}>
      <div className="truncate font-mono text-[11px] uppercase tracking-[0.06em] text-muted" title={label}>{label}</div>
      <div className={`mt-1.5 whitespace-nowrap text-2xl font-bold leading-none sm:text-[28px] ${accent ? "text-accent" : ""}`}>{value}</div>
      <div className="mt-2 line-clamp-3 text-pretty font-mono text-[11px] leading-snug text-muted" title={sub}>{sub}</div>
    </li>
  );
}

function ArtistDna({ artist, leaderboard }: { artist: RankedArtist; leaderboard: RankedArtist[] }) {
  const [slug, setSlug] = useState("");
  const rival = leaderboard.find((a) => a.slug === slug);
  const options = useMemo(
    () => leaderboard.filter((a) => a.slug !== artist.slug).sort((a, b) => a.name.localeCompare(b.name)),
    [leaderboard, artist.slug],
  );
  return (
    <section className={`${CARD} min-w-0 p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Heading className="">Artist DNA{rival && ` vs ${rival.name}`}</Heading>
        <div className="flex gap-1.5 font-mono text-[11px]">
          {rival && (
            <button type="button" onClick={() => setSlug("")} className="min-h-8 rounded border border-border-light px-2.5 text-muted hover:text-text">
              Clear
            </button>
          )}
          <select
            aria-label="Compare with another artist" value={slug} onChange={(e) => setSlug(e.target.value)}
            className="h-8 max-w-[11rem] cursor-pointer rounded border border-accent bg-bg px-2 text-accent"
          >
            <option value="">+ Compare</option>
            {options.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
          </select>
        </div>
      </div>
      <ArtistRadar primary={artist} compare={rival} height={290} />
      {rival ? (
        <>
          <ul className="mb-3 mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 font-mono text-[11px]">
            {[{ a: artist, color: "bg-accent" }, { a: rival, color: "bg-blue" }].map(({ a, color }) => (
              <li key={a.slug} className="flex items-center gap-2">
                <span aria-hidden className={`h-0.5 w-4 ${color}`} />{a.name}
                <b className="text-sm">{a.score.overall}</b>
              </li>
            ))}
          </ul>
          <ScoreDiff a={artist} b={rival} />
          <p className="mt-4 rounded border-l-[3px] border-blue bg-blue/[0.06] px-3 py-2 font-mono text-[11px] leading-relaxed text-muted">
            <b className="text-text">{rival.name}</b>
            {[rival.origin, rival.genres.join(", "), rival.score.note].filter(Boolean).map((t) => ` · ${t}`).join("")}
          </p>
        </>
      ) : (
        <>
          {artist.score.note && (
            <p className="mx-auto mt-2 max-w-md text-center font-mono text-[11px] leading-relaxed text-muted">{artist.score.note}</p>
          )}
          <div className="mt-4 border-t border-border pt-4"><ScoreBreakdown artist={artist} /></div>
        </>
      )}
    </section>
  );
}

export function Overview({ artist, profile, leaderboard, audience, tracks }: {
  artist: RankedArtist; profile: Profile; leaderboard: RankedArtist[]; audience: AudienceStat[]; tracks: TopTrack[];
}) {
  const { rows, places, today } = profile;
  const played = useMemo(() => rows.filter((r) => r.date < today), [rows, today]);
  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {profile.cards.length > 0 && (
        <ul aria-label="Key stats" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {profile.cards.map((c) => <Card key={c.label} {...c} />)}
        </ul>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <ArtistDna artist={artist} leaderboard={leaderboard} />
        {profile.years.length > 0 ? <TrajectoryChart years={profile.years} /> : (
          <Empty title="No gig history yet">
            We haven’t collected any shows for {artist.name}. The gig stats, map and network appear once we have.
          </Empty>
        )}
      </div>
      <Audience history={audience} tracks={tracks} name={artist.name} />
      {rows.length > 0 && <WorldMap rows={rows} places={places} today={today} />}
      <TopCities rows={played} places={places} />
    </div>
  );
}
