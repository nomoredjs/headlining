import { AXIS_LABELS, WEIGHTS } from "@/lib/scoring";
import { AXES, type Axis, type RankedArtist } from "@/lib/types";

const BY_WEIGHT = [...AXES].sort((a, b) => WEIGHTS[b] - WEIGHTS[a]);

/** Which axes are measured and which are judgement calls, read from the scores themselves. */
function provenance(artists: RankedArtist[]) {
  const computed = (axis: Axis) => artists.filter((a) => a.score.axis_sources?.[axis] === "computed").length;
  const some = AXES.filter((axis) => computed(axis) > 0);
  const none = AXES.filter((axis) => computed(axis) === 0);
  const names = (list: Axis[]) => list.map((axis) => AXIS_LABELS[axis].full).join(", ");
  return {
    computed: some.map((axis) => `${AXIS_LABELS[axis].full} (${computed(axis)} of ${artists.length} artists)`).join(", "),
    seeded: names(none),
    allSeeded: some.length === 0,
    typical: artists.filter((a) => Object.values(a.score.axis_sources ?? {}).includes("typical")).length,
  };
}

export function Methodology({ artists }: { artists: RankedArtist[] }) {
  const { computed, seeded, allSeeded, typical } = provenance(artists);
  return (
    <div className="mt-8 rounded-lg border border-border bg-surface p-4">
      <h3 className="mb-2 font-mono text-xs uppercase tracking-[0.1em] text-text">Methodology</h3>
      <div className="flex max-w-4xl flex-col gap-2 font-mono text-[11px] leading-relaxed text-[#A0A0A0]">
        <p>
          Overall rating weighted:{" "}
          {BY_WEIGHT.map((axis) => `${AXIS_LABELS[axis].full} (${Math.round(WEIGHTS[axis] * 100)}%)`).join(" + ")}.
          Artists whose three best axes average 85 or more cannot fall below 78 overall, and 90 or more cannot
          fall below 82.
        </p>
        <p>
          An artist with no shows in the past 12 months and none announced is marked inactive. Their Festival,
          Club, Geographic and Connectivity scores drop further the longer they stay away, for up to two years,
          and the minimums above stop applying.
        </p>
        <p>
          {allSeeded
            ? "All eight axes are currently scored by hand."
            : `Computed from collected data: ${computed}.${seeded ? ` Scored by hand: ${seeded}.` : ""} Where an artist has no data for an axis, or few shows on record, a hand score or a middle score fills in.`}
        </p>
        {!allSeeded && (
          <>
            <p>
              Every artist goes through the same formula. Shows fade with age, halving after three years for Festival
              and residencies and after six for the rest, so the rating is about now. Club looks at how good the rooms
              are before how many nights. Festival counts how big the festivals are and how popular the artist is among
              the acts there, because billing order isn&apos;t published. Connectivity counts who an artist shares bills
              with, where a club night for two says more than a festival for two hundred, and who they play back to back with.
              Social is half Instagram, then Spotify, Songkick and SoundCloud.
            </p>
            <p>
              Scene Authority comes from who an artist shares bills with more than chance would predict, who they play
              back to back with, how long they have been playing, the clubs they play and the labels they are on. For some artists half of it is a
              judgement made by hand, because respect doesn&apos;t fully show up in data. Tested on hand-scored artists
              with their own score hidden, the formula lands about 6 points off on average.
              {typical > 0 && ` ${typical} ${typical === 1 ? "artist has" : "artists have"} an axis with no data yet, filled with the middle score.`}
            </p>
          </>
        )}
        <p>
          Sources: Songkick for gig history, 19hz.info and the clubs themselves for nights it misses, Wikipedia for discographies and awards, kworb.net for Spotify
          numbers, search listings for Instagram followers (rounded, December 2026), festival lineups and press for back-to-back sets, DJ Mag Top 100 DJs 2025 for poll position. Editorial notes and trajectory badges are
          editorial judgement.
        </p>
        <p>
          DJM is the DJ Mag 2025 position. A dash means the artist was not in the top 100. The # column always
          shows overall rank, whichever way the table is sorted.
        </p>
      </div>
    </div>
  );
}
