"use client";

import { useState } from "react";
import { plural } from "@/lib/format";
import type { ReleaseRow, ReleaseSummary } from "@/lib/stats";
import { CARD, Empty, Heading } from "./ui";

const PAGE = 40;

export function Releases({ releases, summary, today, name }: {
  releases: ReleaseRow[]; summary: ReleaseSummary; today: string; name: string;
}) {
  const [shown, setShown] = useState(PAGE);
  if (!releases.length) {
    return (
      <Empty title="No discography yet">
        We only list releases we can source, and haven’t found a sourced discography for {name}.
        {summary.labels.length > 0 && ` Known labels: ${summary.labels.join(", ")}.`}
      </Empty>
    );
  }
  const recent = Number(today.slice(0, 4)) - 1;
  const facts = [
    plural(summary.total, "release"),
    summary.numberOnes && `${summary.numberOnes}x chart #1`,
    summary.awards && plural(summary.awards, "award or nomination", "awards and nominations"),
  ].filter(Boolean);

  return (
    <section>
      <Heading className="mb-5">Discography timeline</Heading>
      <ol className="flex flex-col gap-1">
        {releases.slice(0, shown).map((r) => {
          const isRecent = r.year !== null && r.year >= recent;
          return (
            <li
              key={r.id}
              className={`grid grid-cols-[3rem_1fr] gap-x-3 gap-y-1 rounded-md border-l-[3px] px-3 py-3 odd:bg-surface md:grid-cols-[3.5rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:items-center md:px-4 ${isRecent ? "border-accent" : "border-border-light"}`}
            >
              <span className={`font-mono text-xs font-bold ${isRecent ? "text-accent" : "text-muted"}`}>{r.year ?? "n.d."}</span>
              <span className="min-w-0 break-words text-sm font-bold">
                “{r.title}”
                {r.type && <span className="ml-2 font-mono text-[10px] font-medium uppercase text-muted">{r.type}</span>}
              </span>
              <span className="col-start-2 font-mono text-[11px] text-muted empty:hidden md:col-start-auto md:empty:block">
                {r.with.length > 0 && `w/ ${r.with.join(", ")}`}
              </span>
              <span className="col-start-2 font-mono text-[11px] leading-relaxed text-muted empty:hidden md:col-start-auto md:empty:block">
                {r.awards.length > 0 && <span className="text-yellow">{r.awards.join(" · ")}</span>}
                {r.awards.length > 0 && r.notes.length > 0 && " · "}
                {r.notes.map((n, i) => (
                  <span key={n} className={/#\d/.test(n) ? "text-yellow" : ""}>{i > 0 && " · "}{n}</span>
                ))}
              </span>
            </li>
          );
        })}
      </ol>
      {releases.length > shown && (
        <button
          type="button" onClick={() => setShown(releases.length)}
          className="mt-3 min-h-9 w-full rounded-md border border-border font-mono text-[11px] font-semibold text-muted hover:border-border-light hover:text-text"
        >
          Show {releases.length - shown} more
        </button>
      )}
      <p className={`${CARD} mt-6 p-4 font-mono text-xs leading-relaxed text-muted`}>
        <span className="text-text">{facts.join(" · ")}</span>
        {summary.labels.length > 0 && ` · ${summary.labels.length === 1 ? "Label" : "Labels"}: ${
          summary.labels.slice(0, 6).join(", ")}${summary.labels.length > 6 ? ` +${summary.labels.length - 6} more` : ""}`}
      </p>
    </section>
  );
}
