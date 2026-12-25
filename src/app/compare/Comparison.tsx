import Link from "next/link";
import { TierBadge, TrajectoryBadge, ink } from "@/components/Badges";
import { ArtistRadar } from "@/components/charts/ArtistRadar";
import { getArtistBundle } from "@/lib/data";
import { AXIS_LABELS, getTier } from "@/lib/scoring";
import { AXES, type RankedArtist } from "@/lib/types";
import { ComparePickers } from "./ComparePickers";
import { keyFacts, lead, type Fact } from "./facts";
import type { Matchup } from "./matchup";

const A = "#FF3D00";
const B = "#448AFF";

export async function Comparison({ leaderboard, match }: { leaderboard: RankedArtist[]; match: Matchup }) {
  const { a, b, problem } = match;
  const options = leaderboard
    .map(({ slug, name }) => ({ slug, name }))
    .sort((x, y) => x.name.localeCompare(y.name));

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <h1 className="mb-4 text-xl font-bold tracking-tight sm:text-2xl">
        {a && b ? `${a.name} vs ${b.name}` : "Compare artists"}
      </h1>
      <ComparePickers options={options} a={a?.slug ?? null} b={b?.slug ?? null} />
      {problem && (
        <p role="alert" className="mt-6 rounded-lg border border-yellow/25 bg-yellow/5 px-4 py-3 text-sm">
          {problem}
        </p>
      )}
      {a && b && <HeadToHead a={a} b={b} />}
    </main>
  );
}

async function HeadToHead({ a, b }: { a: RankedArtist; b: RankedArtist }) {
  const [bundleA, bundleB] = await Promise.all([getArtistBundle(a.slug), getArtistBundle(b.slug)]);
  const facts = bundleA && bundleB
    ? keyFacts(bundleA, bundleB, new Date().toISOString().slice(0, 10))
    : [];
  const scores: Fact[] = AXES.map((axis) => ({
    label: AXIS_LABELS[axis].full, a: a.score[axis], b: b.score[axis],
  }));

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
        <Corner artist={a} color={A} />
        <Corner artist={b} color={B} />
      </div>

      <Verdict a={a} b={b} scores={scores} />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Artist DNA">
          <ArtistRadar primary={a} compare={b} height={340} />
          <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 font-mono text-[11px]">
            <LegendKey name={a.name} color={A} />
            <LegendKey name={b.name} color={B} dashed />
          </div>
        </Panel>
        <Panel title="Stat by stat">
          <Tape a={a} b={b} rows={scores} bars />
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Key facts">
          <div className="mx-auto max-w-3xl">
            <Tape a={a} b={b} rows={facts} />
          </div>
          {facts.some((f) => f.label === "Career gigs") && (
            <p className="mx-auto mt-3 max-w-3xl font-mono text-[11px] leading-relaxed text-muted">
              Gig counts are the shows listed on Songkick, which can miss club nights. A dash means no data yet.
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}

function Corner({ artist: x, color }: { artist: RankedArtist; color: string }) {
  const tier = getTier(x.score.overall);
  return (
    <div className="relative rounded-xl border border-border bg-surface p-3 hover:bg-surface-hover sm:p-5" style={{ borderTop: `3px solid ${color}` }}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] text-2xl font-bold"
          style={{ color: ink(tier.color), borderColor: tier.color, boxShadow: `0 0 20px ${tier.color}33` }}
        >
          {x.score.overall}
        </div>
        <div className="min-w-0">
          <Link href={`/artist/${x.slug}`} className="text-lg font-bold leading-tight tracking-tight after:absolute after:inset-0 sm:text-2xl">
            {x.name}
          </Link>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <TierBadge overall={x.score.overall} />
            <TrajectoryBadge trajectory={x.score.trajectory} />
          </div>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-muted">
            {[x.origin, x.genres.join(", ")].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      {x.score.note && <p className="mt-3 text-xs leading-relaxed text-[#B0B0B0]">{x.score.note}</p>}
    </div>
  );
}

function Verdict({ a, b, scores }: { a: RankedArtist; b: RankedArtist; scores: Fact[] }) {
  const winsA = scores.filter((s) => lead(s) > 0).length;
  const winsB = scores.filter((s) => lead(s) < 0).length;
  const level = scores.length - winsA - winsB;
  const margin = a.score.overall - b.score.overall;
  const leader = margin >= 0 ? a : b;
  const trailer = margin >= 0 ? b : a;
  const widest = scores.reduce((x, y) => (Math.abs(lead(y)) > Math.abs(lead(x)) ? y : x));

  return (
    <section aria-label="Verdict" className="mt-4 rounded-xl border border-border bg-surface px-4 py-4 text-center sm:px-5">
      <p className="text-lg font-bold tracking-tight sm:text-xl">
        {margin === 0
          ? `Level at ${a.score.overall} overall`
          : `${leader.name} leads ${leader.score.overall} to ${trailer.score.overall}`}
      </p>
      <p className="mt-1.5 font-mono text-xs leading-relaxed text-[#B0B0B0]">
        {a.name} wins {winsA} {winsA === 1 ? "axis" : "axes"}, {b.name} wins {winsB}
        {level > 0 && `, ${level} level`}.
        {lead(widest) !== 0 &&
          ` Widest gap: ${widest.label}, ${(lead(widest) > 0 ? a : b).name} by ${Math.abs(lead(widest))}.`}
      </p>
      <p className="mt-1.5 font-mono text-[11px] text-muted">
        Scores measure presence, reach and cultural impact, not skill.
      </p>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="h-full rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.1em] text-muted">{title}</h2>
      {children}
    </section>
  );
}

function LegendKey({ name, color, dashed }: { name: string; color: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="w-5 border-t-2" style={{ borderColor: color, borderStyle: dashed ? "dashed" : "solid" }} />
      {name}
    </span>
  );
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const show = (value: number | null, prefix = "") =>
  value === null ? "—" : prefix + (value >= 10_000 ? compact.format(value) : value.toLocaleString("en"));

/** Tale of the tape: A on the left, B on the right, the winner of each row in full colour. */
function Tape({ a, b, rows, bars }: { a: RankedArtist; b: RankedArtist; rows: Fact[]; bars?: boolean }) {
  return (
    <table className="w-full table-fixed border-collapse font-mono text-xs">
      <thead>
        <tr className="text-[11px]">
          <th scope="col" className="pb-2 text-left font-bold text-accent">{a.name}</th>
          <th scope="col" className="w-[112px] sm:w-[136px]"><span className="sr-only">Category</span></th>
          <th scope="col" className="pb-2 text-right font-bold text-blue">{b.name}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const diff = lead(row);
          return (
            <tr key={row.label} className="border-t border-border">
              <Side value={row.a} prefix={row.prefix} wins={diff > 0} loses={diff < 0} diff={bars ? Math.abs(diff) : 0} color={A} bars={bars} />
              <th scope="row" className="px-1 py-2 text-center text-[11px] font-normal text-muted">{row.label}</th>
              <Side value={row.b} prefix={row.prefix} wins={diff < 0} loses={diff > 0} diff={bars ? Math.abs(diff) : 0} color={B} bars={bars} right />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Side({ value, prefix, wins, loses, diff, color, bars, right }: {
  value: number | null;
  prefix?: string;
  wins: boolean;
  loses: boolean;
  diff: number;
  color: string;
  bars?: boolean;
  right?: boolean;
}) {
  return (
    <td className="py-2">
      <div className={`flex items-center gap-1.5 ${right ? "flex-row-reverse" : ""}`}>
        <span className={`tabular-nums ${bars ? "w-6" : ""} ${right ? "text-right" : ""} ${wins ? "text-sm font-bold" : loses ? "text-[#A0A0A0]" : ""}`}>
          {show(value, prefix)}
        </span>
        {/* The slot is there on both sides so every bar shares one scale. */}
        <span className={`flex ${bars ? "w-7 shrink-0" : ""} ${right ? "justify-end" : ""}`}>
          {wins && (
            <span
              className="rounded px-1 py-0.5 text-[10px] font-bold leading-none"
              style={{ color, background: `${color}22` }}
            >
              {diff > 0 ? `+${diff}` : <span aria-hidden>{right ? "▶" : "◀"}</span>}
              <span className="sr-only"> leads</span>
            </span>
          )}
        </span>
        {bars && (
          <span aria-hidden className={`hidden h-1.5 flex-1 overflow-hidden rounded-full bg-border min-[360px]:flex ${right ? "" : "justify-end"}`}>
            <span className="h-full rounded-full" style={{ width: `${value}%`, background: color, opacity: loses ? 0.4 : 1 }} />
          </span>
        )}
      </div>
    </td>
  );
}
