"use client";

import { useMemo, useState } from "react";
import { formatRange, plural } from "@/lib/format";
import type { GigRow, Place } from "@/lib/stats";
import { BILLING_INK, TYPE_INK } from "./badges";
import { Choices, Empty } from "./ui";

const PAGE = 40;

function Row({ gig, place, upcoming }: { gig: GigRow; place: Place | null; upcoming: boolean }) {
  const where = place && [place.city, place.country].filter(Boolean).join(", ");
  const lineup = gig.with.length ? `w/ ${gig.with.join(", ")}${gig.withMore ? ` +${gig.withMore}` : ""}` : null;
  const detail = [gig.sub, lineup].filter(Boolean).join(" · ");
  const Tag = gig.url ? "a" : "div";
  return (
    <li className="rounded-md odd:bg-surface">
      <Tag
        {...(gig.url && { href: gig.url, target: "_blank", rel: "noopener noreferrer" })}
        className="grid grid-cols-[5.25rem_1fr] gap-x-3 gap-y-1 rounded-md px-3 py-2.5 font-mono text-xs hover:bg-surface-hover md:grid-cols-[7rem_minmax(0,1fr)_13rem_5rem_7rem] md:items-center md:gap-x-4 md:px-4"
      >
        <span className={upcoming ? "font-semibold text-green" : "text-muted"}>{formatRange(gig.date, gig.end)}</span>
        <span className="min-w-0">
          <span className={`block break-words font-semibold ${upcoming ? "text-text" : "text-text/80"}`}>{gig.title}</span>
          {detail && <span className="mt-0.5 block truncate text-[11px] text-muted" title={detail}>{detail}</span>}
        </span>
        <span className="col-start-2 text-muted md:col-start-auto">{where}</span>
        <span className="col-start-2 flex gap-3 text-[10px] font-semibold uppercase tracking-[0.08em] md:contents">
          <span className={gig.type ? TYPE_INK[gig.type] : ""}>{gig.type}</span>
          <span className={gig.billing ? BILLING_INK[gig.billing] : "text-muted"}>
            {gig.billing ?? <><span aria-hidden className="hidden md:inline">–</span><span className="sr-only">billing unknown</span></>}
          </span>
        </span>
      </Tag>
    </li>
  );
}

function Section({ title, tone, gigs, places, upcoming = false }: {
  title: string; tone: string; gigs: GigRow[]; places: Place[]; upcoming?: boolean;
}) {
  // A short tail isn't worth a button.
  const [shown, setShown] = useState(gigs.length <= PAGE * 1.5 ? gigs.length : PAGE);
  const rest = gigs.length - shown;
  return (
    <section>
      <h2 className={`mb-3 font-mono text-sm font-bold ${tone}`}>
        {title} <span className="font-medium">({plural(gigs.length, "show")})</span>
      </h2>
      <ul>
        {gigs.slice(0, shown).map((g) => (
          <Row key={g.id} gig={g} place={g.place === null ? null : places[g.place]} upcoming={upcoming} />
        ))}
      </ul>
      {rest > 0 && (
        <button
          type="button" onClick={() => setShown(shown + PAGE * 2)}
          className="mt-2 min-h-9 w-full rounded-md border border-border font-mono text-[11px] font-semibold text-muted hover:border-border-light hover:text-text"
        >
          Show {Math.min(rest, PAGE * 2)} more
        </button>
      )}
    </section>
  );
}

export function Gigs({ rows, places, today, name }: { rows: GigRow[]; places: Place[]; today: string; name: string }) {
  const { upcoming, years } = useMemo(() => {
    const byYear = new Map<string, GigRow[]>();
    for (const r of rows) {
      if (r.date >= today) continue;
      const year = r.date.slice(0, 4);
      byYear.set(year, [...(byYear.get(year) ?? []), r]);
    }
    return { upcoming: rows.filter((r) => r.date >= today).reverse(), years: [...byYear.entries()] };
  }, [rows, today]);
  const [filter, setFilter] = useState("latest");
  const [allYears, setAllYears] = useState(3);

  if (!rows.length) {
    return <Empty title="No gigs yet">We haven’t collected any shows for {name}.</Empty>;
  }

  const visible = filter === "all" ? years.slice(0, allYears)
    : filter === "latest" ? years.slice(0, 1)
    : years.filter(([y]) => y === filter);
  const showUpcoming = upcoming.length > 0 && ["all", "latest", "upcoming"].includes(filter);

  // Upcoming dates can span two years, so the heading names whichever ones they fall in.
  const upcomingYears = [...new Set(upcoming.map((g) => g.date.slice(0, 4)))];

  return (
    <div className="flex flex-col gap-6">
      <Choices
        label="Filter gigs" value={filter} onChange={setFilter}
        options={[
          { value: "latest", label: "Latest" },
          { value: "all", label: "All" },
          ...(upcoming.length ? [{ value: "upcoming", label: "Upcoming", tone: "green" as const }] : []),
          ...years.map(([y]) => ({ value: y, label: y })),
        ]}
      />
      {showUpcoming && upcomingYears.map((y) => (
        <Section
          key={`${filter}-up-${y}`} title={`${y} announced`} tone="text-green" places={places} upcoming
          gigs={upcoming.filter((g) => g.date.startsWith(y))}
        />
      ))}
      {visible.map(([year, gigs]) => (
        <Section key={`${filter}-${year}`} title={year} tone="text-accent" gigs={gigs} places={places} />
      ))}
      {filter === "all" && years.length > allYears && (
        <button
          type="button" onClick={() => setAllYears(allYears + 3)}
          className="min-h-10 rounded-md border border-border-light font-mono text-xs font-semibold hover:bg-surface"
        >
          Show {years.slice(allYears, allYears + 3).map(([y]) => y).join(", ")}
        </button>
      )}
      <p className="font-mono text-[11px] leading-relaxed text-muted">
        Billing is estimated from lineup order and left out where no lineup is published. Select a show for its source page.
      </p>
    </div>
  );
}
