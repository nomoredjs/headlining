"use client";

import { useState } from "react";
import {
  PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip,
} from "recharts";
import { AXIS_LABELS } from "@/lib/scoring";
import { AXES, type RankedArtist } from "@/lib/types";

const PRIMARY = "#FF3D00";
const COMPARE = "#448AFF";
const SURFACE = "#111111";

interface Point { axis: string; full: string; primary: number; compare?: number }

function RadarTooltip({ active, payload, names }: {
  active?: boolean;
  payload?: readonly { payload?: Point }[];
  names: { primary: string; compare?: string };
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const rows = [
    { color: PRIMARY, name: names.primary, value: point.primary },
    ...(names.compare && point.compare !== undefined
      ? [{ color: COMPARE, name: names.compare, value: point.compare }]
      : []),
  ];
  return (
    <div className="rounded-md border border-border-light bg-bg px-3 py-2 font-mono text-[11px] shadow-lg">
      <div className="mb-1 text-muted">{point.full}</div>
      {rows.map((r) => (
        <div key={r.name} className="flex items-center gap-2">
          <span className="h-0.5 w-3" style={{ background: r.color }} />
          <span className="font-bold tabular-nums text-text">{r.value}</span>
          <span className="text-muted">{r.name}</span>
        </div>
      ))}
    </div>
  );
}

export function ArtistRadar({ primary, compare, height = 300 }: {
  primary: RankedArtist;
  compare?: RankedArtist | null;
  height?: number;
}) {
  const [box, setBox] = useState({ width: 320, height });
  // Leaves room for the longest axis label on either side.
  const radius = Math.max(60, Math.min(box.width / 2 - 64, box.height / 2 - 30));
  const data: Point[] = AXES.map((axis) => ({
    axis: AXIS_LABELS[axis].chart,
    full: AXIS_LABELS[axis].full,
    primary: primary.score[axis],
    compare: compare?.score[axis],
  }));
  const describe = (a: RankedArtist) =>
    `${a.name}: ${AXES.map((x) => `${AXIS_LABELS[x].full} ${a.score[x]}`).join(", ")}`;

  return (
    <div
      role="img"
      aria-label={`Radar chart. ${describe(primary)}${compare ? `. ${describe(compare)}` : ""}`}
      style={{ containerType: "inline-size" }}
    >
      {/* On narrow screens the width limits the radius, so the height shrinks with it. */}
      <div style={{ height: `min(${height}px, calc(100cqw - 60px))` }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height }} onResize={(w, h) => setBox({ width: w, height: h })}>
          <RadarChart data={data} outerRadius={radius} accessibilityLayer={false}>
            <PolarGrid stroke="#2A2A2A" />
            <PolarAngleAxis
              dataKey="axis"
              tick={{ fill: "#A0A0A0", fontSize: 11, fontFamily: "var(--font-mono)" }}
            />
            <PolarRadiusAxis tick={false} axisLine={false} domain={[0, 100]} />
            <Tooltip
              isAnimationActive={false}
              content={({ active, payload }) => (
                <RadarTooltip
                  active={active}
                  payload={payload}
                  names={{ primary: primary.name, compare: compare?.name }}
                />
              )}
            />
            <Radar
              name={primary.name} dataKey="primary" stroke={PRIMARY} fill={PRIMARY} fillOpacity={0.14}
              strokeWidth={2} dot={{ r: 4, fill: PRIMARY, fillOpacity: 1, stroke: SURFACE, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {compare && (
              <Radar
                name={compare.name} dataKey="compare" stroke={COMPARE} fill={COMPARE} fillOpacity={0.1}
                strokeWidth={2} strokeDasharray="4 3"
                dot={{ r: 4, fill: COMPARE, fillOpacity: 1, stroke: SURFACE, strokeWidth: 2, strokeDasharray: "0" }}
                isAnimationActive={false}
              />
            )}
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
