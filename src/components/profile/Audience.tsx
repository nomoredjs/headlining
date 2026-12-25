import { growth, latestAudience, type AudienceMetric } from "@/lib/audience";
import { compact, formatDate } from "@/lib/format";
import type { AudienceStat, TopTrack } from "@/lib/types";
import { CARD, Heading } from "./ui";

interface Figure { label: string; value: number; sub: string; metric?: AudienceMetric }

function Change({ history, metric }: { history: AudienceStat[]; metric: AudienceMetric }) {
  const g = growth(history, metric);
  if (!g || g.change === 0) return null;
  return (
    <span className={g.change > 0 ? "text-green" : "text-muted"}>
      {g.change > 0 ? "+" : "−"}{compact(Math.abs(g.change))} since {formatDate(g.since)}
    </span>
  );
}

export function Audience({ history, tracks, name }: { history: AudienceStat[]; tracks: TopTrack[]; name: string }) {
  const now = latestAudience(history);
  const figures: Figure[] = [];
  if (now.monthly_listeners) {
    figures.push({
      label: "Spotify monthly listeners", value: now.monthly_listeners, metric: "monthly_listeners",
      sub: now.peak_listeners ? `Peak ${compact(now.peak_listeners)}` : "",
    });
  }
  if (now.total_streams) {
    figures.push({
      label: "Spotify streams", value: now.total_streams,
      sub: now.daily_streams ? `${compact(now.daily_streams)} a day, features included` : "Features included",
    });
  }
  if (now.soundcloud_followers) {
    figures.push({ label: "SoundCloud followers", value: now.soundcloud_followers, metric: "soundcloud_followers", sub: "" });
  }
  if (now.songkick_followers) {
    figures.push({ label: "Songkick followers", value: now.songkick_followers, metric: "songkick_followers", sub: "Fans who get tour alerts" });
  }
  if (!figures.length) return null;
  const top = tracks[0]?.streams ?? 1;

  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <Heading>Streaming and followers</Heading>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="font-mono text-[11px] text-muted">{f.label}</dt>
            <dd className="mt-1 text-2xl font-bold leading-none sm:text-[28px]" title={f.value.toLocaleString("en-US")}>{compact(f.value)}</dd>
            <dd className="mt-1.5 flex flex-col font-mono text-[11px] leading-snug text-muted">
              {f.sub && <span>{f.sub}</span>}
              {f.metric && <Change history={history} metric={f.metric} />}
            </dd>
          </div>
        ))}
      </dl>
      {tracks.length > 0 && (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="mb-3 font-mono text-[11px] text-muted">Most streamed on Spotify</h3>
          <ol className="grid gap-x-8 gap-y-3 md:grid-flow-col md:grid-cols-2 md:grid-rows-5">
            {tracks.map((t) => (
              <li key={t.position} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-2">
                <span className="font-mono text-[11px] text-muted">{t.position}</span>
                <a
                  href={`https://open.spotify.com/track/${t.spotify_id}`} target="_blank" rel="noreferrer"
                  className="truncate text-sm font-medium hover:text-accent" title={t.title}
                >
                  {t.title}
                </a>
                <span className="font-mono text-xs font-semibold" title={`${t.streams.toLocaleString("en-US")} streams`}>{compact(t.streams)}</span>
                <span aria-hidden className="col-start-2 col-end-4 mt-1.5 h-1 rounded-full bg-border">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(t.streams / top) * 100}%`, opacity: t.is_feature ? 0.45 : 1 }} />
                </span>
              </li>
            ))}
          </ol>
          {tracks.some((t) => t.is_feature) && (
            <p className="mt-4 font-mono text-[11px] text-muted">Faded bars are tracks led by another artist, with {name} as a guest or remixer.</p>
          )}
        </div>
      )}
      <p className="mt-4 font-mono text-[11px] text-muted">
        Sources: {[(now.monthly_listeners || now.total_streams) && (now.total_streams ? "Spotify via kworb.net" : "Spotify"), now.soundcloud_followers && "SoundCloud", now.songkick_followers && "Songkick"].filter(Boolean).join(", ")}.
        {now.streams_as_of && ` Streams as of ${formatDate(now.streams_as_of)}.`}
      </p>
    </section>
  );
}
