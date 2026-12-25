export const CARD = "rounded-xl border border-border bg-surface";

export function Heading({ children, className = "mb-4" }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`font-mono text-xs font-medium uppercase tracking-[0.1em] text-muted ${className}`}>{children}</h2>
  );
}

export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${CARD} flex flex-col justify-center border-dashed px-6 py-10 text-center`}>
      <p className="font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

/** A row of toggle buttons where one is active. */
export function Choices<T extends string | number>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string; tone?: "green" }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value;
        const on = o.tone === "green" ? "border-green bg-green text-bg" : "border-accent bg-accent text-bg";
        const off = o.tone === "green" ? "text-green" : "text-muted";
        return (
          <button
            key={o.value} type="button" aria-pressed={active} onClick={() => onChange(o.value)}
            className={`min-h-8 rounded-md border px-3 py-1 font-mono text-[11px] font-semibold uppercase transition-colors ${
              active ? on : `border-border hover:border-border-light hover:text-text ${off}`
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
