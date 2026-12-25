import { TrajectoryBadge, ink } from "@/components/Badges";
import { compact, initials } from "@/lib/format";
import { getTier } from "@/lib/scoring";
import type { RankedArtist } from "@/lib/types";

function Stat({ label, children, gold }: { label: string; children: React.ReactNode; gold?: boolean }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-semibold ${gold ? "text-yellow" : "text-text"}`}>{children}</dd>
    </div>
  );
}

export function Hero({ artist, onTour, total }: { artist: RankedArtist; onTour: boolean; total: number }) {
  const { score } = artist;
  const tier = getTier(score.overall);
  const bio = [artist.real_name !== artist.name && artist.real_name, artist.origin, artist.born && `b. ${artist.born}`]
    .filter(Boolean).join(" · ");

  return (
    <section className="flex flex-col gap-5 border-b border-border px-4 pb-6 pt-8 sm:flex-row sm:gap-7 sm:px-6">
      <div className="relative h-24 w-24 shrink-0 sm:h-[120px] sm:w-[120px]">
        <div
          aria-hidden
          className="flex h-full w-full items-center justify-center rounded-xl border-2 border-accent bg-gradient-to-br from-accent/15 to-purple/15 text-3xl font-bold text-accent sm:text-[40px]"
        >
          {initials(artist.name)}
        </div>
        <div
          role="img" aria-label={`Overall rating ${score.overall}, ${tier.label.toLowerCase()}`}
          className="absolute -right-4 -top-4 flex h-14 w-14 items-center justify-center rounded-full border-[3px] bg-bg text-[22px] font-bold leading-none"
          style={{
            color: ink(tier.color), borderColor: tier.color,
            boxShadow: `0 0 20px ${tier.color}44, 0 0 40px ${tier.color}22`,
          }}
        >
          {score.overall}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-3xl font-bold leading-none tracking-tight sm:text-4xl">{artist.name}</h1>
          {onTour && (
            <span className="inline-flex items-center gap-1.5 rounded bg-green/10 px-2 py-1 font-mono text-[10px] font-bold leading-none text-green">
              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-green" />TOURING
            </span>
          )}
          <TrajectoryBadge trajectory={score.trajectory} />
        </div>
        {bio && <p className="mb-3 font-mono text-[13px] text-muted">{bio}</p>}
        {artist.genres.length > 0 && (
          <ul aria-label="Genres" className="mb-3 flex flex-wrap gap-2">
            {artist.genres.map((g) => (
              <li key={g} className="rounded-full border border-border-light px-2.5 py-0.5 font-mono text-[11px] text-muted">{g}</li>
            ))}
          </ul>
        )}
        <dl className="flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-xs">
          <Stat label="Rank">
            #{artist.rank} of {total} <span className="font-bold" style={{ color: ink(tier.color) }}>{tier.label}</span>
          </Stat>
          {artist.djmag_2025_position && <Stat label="DJ Mag 2025">#{artist.djmag_2025_position}</Stat>}
          {artist.instagram_followers && <Stat label="IG">{compact(artist.instagram_followers)}</Stat>}
          {artist.spotify_monthly_listeners && (
            <Stat label="Spotify">{compact(artist.spotify_monthly_listeners)} monthly</Stat>
          )}
          {artist.total_streams && <Stat label="Streams">{compact(artist.total_streams)}</Stat>}
          {artist.label && <Stat label="Label">{artist.label}</Stat>}
          {artist.grammy && <Stat label="Grammy" gold>{artist.grammy}</Stat>}
          {artist.aria && <Stat label="ARIA" gold>{artist.aria}</Stat>}
        </dl>
      </div>
    </section>
  );
}
