"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

interface Option { slug: string; name: string }

export function ComparePickers({ options, a, b }: { options: Option[]; a: string | null; b: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const show = (nextA: string | null, nextB: string | null) => {
    const url = nextA && nextB
      ? `/compare/${nextA}/${nextB}`
      : `/compare?${new URLSearchParams({ ...(nextA && { a: nextA }), ...(nextB && { b: nextB }) })}`;
    startTransition(() => router.push(url, { scroll: false }));
  };

  return (
    <div
      aria-busy={pending}
      className={`grid grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)] items-end gap-2 transition-opacity sm:gap-4 ${
        pending ? "opacity-60" : ""
      }`}
    >
      <Picker label="Artist A" color="#FF3D00" value={a} other={b} options={options} onPick={(slug) => show(slug, b)} />
      <button
        type="button"
        aria-label="Swap sides"
        title="Swap sides"
        disabled={!a || !b}
        onClick={() => show(b, a)}
        className="flex h-10 w-10 items-center justify-center rounded-md border border-border-light bg-surface text-text hover:bg-surface-hover disabled:opacity-40"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2 5.5h11M10 2.5l3 3-3 3M14 10.5H3M6 7.5l-3 3 3 3" />
        </svg>
      </button>
      <Picker label="Artist B" color="#448AFF" value={b} other={a} options={options} onPick={(slug) => show(a, slug)} />
    </div>
  );
}

function Picker({ label, color, value, other, options, onPick }: {
  label: string;
  color: string;
  value: string | null;
  other: string | null;
  options: Option[];
  onPick: (slug: string) => void;
}) {
  return (
    <label className="min-w-0">
      <span className="mb-1.5 flex items-center gap-2 font-mono text-[11px] text-muted">
        <span className="h-0.5 w-4" style={{ background: color }} />
        {label}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onPick(e.target.value)}
        className="h-10 w-full rounded-md border bg-surface px-2 text-base font-bold text-text sm:px-3"
        style={{ borderColor: color }}
      >
        {value === null && <option value="" disabled>Pick an artist</option>}
        {options.map((o) => (
          <option key={o.slug} value={o.slug} disabled={o.slug === other}>{o.name}</option>
        ))}
      </select>
    </label>
  );
}
