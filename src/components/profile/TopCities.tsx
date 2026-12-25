"use client";

import { useMemo, useState } from "react";
import { cityStats, type GigRow, type Place } from "@/lib/stats";
import { CARD, Heading } from "./ui";

export function TopCities({ rows, places }: { rows: GigRow[]; places: Place[] }) {
  const [all, setAll] = useState(false);
  const cities = useMemo(() => cityStats(rows, places), [rows, places]);
  if (!cities.length) return null;
  const top = cities.slice(0, 5);
  const max = top[0].count;

  return (
    <section className={`${CARD} p-4 sm:p-5`}>
      <Heading>Most played cities, career</Heading>
      <ol className="grid gap-3 sm:grid-cols-5 sm:gap-4">
        {top.map((c, i) => (
          <li key={c.id} className="grid grid-cols-[3.25rem_1fr] items-center gap-x-3 sm:block sm:text-center">
            <div className={`text-xl font-bold sm:text-[28px] sm:leading-tight ${i === 0 ? "text-accent" : ""}`}>{c.count}x</div>
            <div>
              <div className="truncate font-mono text-xs text-muted" title={c.city}>{c.city}</div>
              <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-border sm:mt-2">
                <div
                  className={`h-full rounded-full ${i === 0 ? "bg-accent" : "bg-[#666666]"}`}
                  style={{ width: `${(c.count / max) * 100}%` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
      {cities.length > top.length && (
        <button
          type="button" aria-expanded={all} onClick={() => setAll(!all)}
          className="mt-4 min-h-8 font-mono text-[11px] font-semibold text-accent-soft hover:text-text"
        >
          {all ? "Hide full list" : `All ${cities.length} cities`}
        </button>
      )}
      {all && (
        <ol className="mt-2 max-h-80 gap-x-8 overflow-y-auto pr-3 font-mono text-xs sm:columns-2 lg:columns-3">
          {cities.map((c) => (
            <li key={c.id} className="flex justify-between gap-3 border-b border-border py-1.5">
              <span className="min-w-0 truncate">{c.city}{c.country && <span className="text-muted">, {c.country}</span>}</span>
              <span className="font-bold tabular-nums">{c.count}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
