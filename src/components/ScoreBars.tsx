import { AXIS_LABELS, getTier } from "@/lib/scoring";
import { AXES, type RankedArtist } from "@/lib/types";
import { ink } from "./Badges";

const PRIMARY = "#FF3D00";
const COMPARE = "#448AFF";

export function ScoreBreakdown({ artist }: { artist: RankedArtist }) {
  const { score } = artist;
  const tier = getTier(score.overall);
  return (
    <div>
      <div className="mb-3 flex items-center justify-center gap-3">
        <div
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 text-lg font-bold"
          style={{ color: ink(tier.color), borderColor: tier.color, boxShadow: `0 0 12px ${tier.color}33` }}
        >
          {score.overall}
        </div>
        <div>
          <div className="text-sm font-bold" style={{ color: ink(tier.color) }}>{tier.label}</div>
          <div className="font-mono text-[10px] tracking-wider text-muted">OVERALL RATING</div>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {AXES.map((axis) => {
          const value = score[axis];
          return (
            <li key={axis} className="flex items-center gap-2 font-mono text-[11px]">
              <span className="w-[104px] shrink-0 text-right text-muted">{AXIS_LABELS[axis].full}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${value}%`,
                    background: value >= 90 ? PRIMARY : value >= 80 ? "#FF6B3D" : "#666666",
                  }}
                />
              </span>
              <span className={`w-6 text-right font-bold tabular-nums ${value >= 90 ? "text-accent" : "text-text"}`}>
                {value}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ScoreDiff({ a, b }: { a: RankedArtist; b: RankedArtist }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {AXES.map((axis) => {
        const va = a.score[axis];
        const vb = b.score[axis];
        const diff = va - vb;
        return (
          <li key={axis} className="font-mono text-[11px]">
            <span className="sr-only">
              {`${AXIS_LABELS[axis].full}: ${a.name} ${va}, ${b.name} ${vb}`}
            </span>
            <span aria-hidden className="flex items-center gap-2">
              <span className="w-[72px] shrink-0 text-right text-muted">{AXIS_LABELS[axis].chart}</span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="h-1 overflow-hidden rounded-full bg-border">
                  <span className="block h-full rounded-full" style={{ width: `${va}%`, background: PRIMARY }} />
                </span>
                <span className="h-1 overflow-hidden rounded-full bg-border">
                  <span className="block h-full rounded-full" style={{ width: `${vb}%`, background: COMPARE }} />
                </span>
              </span>
              <span className="w-6 text-right font-bold tabular-nums text-accent">{va}</span>
              <span className="w-6 text-right font-bold tabular-nums text-blue">{vb}</span>
              <span
                className={`w-8 text-right font-bold tabular-nums ${
                  diff > 0 ? "text-green" : diff < 0 ? "text-[#FF5252]" : "text-muted"
                }`}
              >
                {diff > 0 ? `+${diff}` : diff}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
