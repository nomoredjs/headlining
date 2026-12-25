"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { plural } from "@/lib/format";
import type { YearPoint } from "@/lib/stats";
import { CARD, Heading } from "./ui";

const BILLING = "#FF3D00";
const GIGS = "#448AFF";
const SURFACE = "#111111";
const GRID = "#222222";
const TICK = { fill: "#888888", fontSize: 11, fontFamily: "var(--font-mono)" };
const MARGIN = { top: 8, right: 12, bottom: 0, left: 0 };

function YearTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: YearPoint }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-md border border-border-light bg-bg px-3 py-2 font-mono text-[11px] shadow-lg">
      <div className="mb-1 text-muted">{p.year}</div>
      <div className="flex items-center gap-2">
        <span className="h-0.5 w-3" style={{ background: BILLING }} />
        <b className="text-text">{p.billing === null ? "Unknown" : `${p.billing}%`}</b>
        <span className="text-muted">{p.billing === null ? "billing" : `headlined, ${p.headliner} of ${p.known} known`}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="h-0.5 w-3" style={{ background: GIGS }} />
        <b className="text-text">{p.gigs}</b>
        <span className="text-muted">{p.gigs === 1 ? "show" : "shows"} played</span>
      </div>
    </div>
  );
}

const FEW = 5;

function BillingDot({ cx, cy, payload, index }: { cx?: number; cy?: number; payload?: YearPoint; index?: number }) {
  if (cx == null || cy == null || !payload || payload.billing === null) return <g key={index} />;
  const few = payload.known < FEW;
  return (
    <circle
      key={index} cx={cx} cy={cy} r={few ? 3.5 : 4} fill={few ? SURFACE : BILLING}
      stroke={few ? BILLING : SURFACE} strokeWidth={few ? 1.5 : 2}
    />
  );
}

const Label = ({ color, children }: { color: string; children: React.ReactNode }) => (
  <h3 className="mb-1 flex items-center gap-2 font-mono text-[11px] text-text">
    <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: color }} />{children}
  </h3>
);

// Two stacked panels on one time axis. A shared plot would need two unrelated y-scales.
export function TrajectoryChart({ years }: { years: YearPoint[] }) {
  const known = years.reduce((n, y) => n + y.known, 0);
  const gigs = years.reduce((n, y) => n + y.gigs, 0);
  const last = years[years.length - 1];
  const thin = years.some((y) => y.known > 0 && y.known < FEW);
  const x = { dataKey: "year", tickLine: false, minTickGap: 14, interval: "preserveStartEnd" as const };

  return (
    <section className={`${CARD} relative flex min-w-0 flex-col p-4 sm:p-5`}>
      <Heading>Career trajectory</Heading>
      {known > 0 && (
        <>
          <Label color={BILLING}>Billing score, % of shows headlined</Label>
          <div className="min-h-[200px] flex-[3]" aria-hidden>
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
              <AreaChart data={years} syncId="career" margin={MARGIN} accessibilityLayer={false}>
                <defs>
                  <linearGradient id="billing-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BILLING} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={BILLING} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis {...x} tick={false} height={4} axisLine={{ stroke: GRID }} />
                <YAxis domain={[0, 100]} ticks={[0, 50, 100]} width={34} tick={TICK} axisLine={false} tickLine={false} />
                <Tooltip content={YearTooltip} cursor={{ stroke: "#555555" }} isAnimationActive={false} />
                <Area
                  type="monotone" dataKey="billing" stroke={BILLING} strokeWidth={2} fill="url(#billing-fill)"
                  dot={BillingDot}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      <div className={known > 0 ? "mt-4" : ""}><Label color={GIGS}>Shows played</Label></div>
      <div className="min-h-[150px] flex-[2]" aria-hidden>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 150 }}>
          <BarChart data={years} syncId="career" margin={MARGIN} accessibilityLayer={false}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis {...x} tick={TICK} axisLine={{ stroke: GRID }} />
            <YAxis width={34} tick={TICK} axisLine={false} tickLine={false} allowDecimals={false} tickCount={4} />
            {/* The upper panel's synced tooltip already covers both measures. */}
            <Tooltip
              content={known > 0 ? () => null : YearTooltip} cursor={{ fill: "#FFFFFF0D", stroke: "none" }} isAnimationActive={false}
            />
            <Bar dataKey="gigs" fill={GIGS} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>Shows and billing by year</caption>
          <thead><tr><th>Year</th><th>Shows played</th><th>Headlined, of shows with known billing</th></tr></thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.year}><th>{y.year}</th><td>{y.gigs}</td><td>{y.known ? `${y.headliner} of ${y.known}` : "unknown"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 font-mono text-[11px] leading-relaxed text-muted">
        {known > 0
          ? `Billing is estimated from lineup order, known for ${known.toLocaleString("en-US")} of ${plural(gigs, "show")}.${thin ? ` Hollow points rest on fewer than ${FEW}.` : ""} ${last.year} counts shows played so far.`
          : `No lineup order published for these shows, so there is no billing score. ${last.year} counts shows played so far.`}
      </p>
    </section>
  );
}
