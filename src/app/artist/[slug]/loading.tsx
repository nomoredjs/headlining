const Block = ({ className }: { className: string }) => <div className={`animate-pulse rounded-xl bg-surface ${className}`} />;

export default function Loading() {
  return (
    <main role="status" aria-label="Loading artist">
      <div className="flex flex-col gap-5 border-b border-border px-4 pb-6 pt-8 sm:flex-row sm:gap-7 sm:px-6">
        <Block className="h-24 w-24 shrink-0 sm:h-[120px] sm:w-[120px]" />
        <div className="flex-1 space-y-3">
          <Block className="h-9 w-56" />
          <Block className="h-4 w-72 max-w-full" />
          <Block className="h-4 w-48" />
        </div>
      </div>
      <div className="h-[var(--subnav-h)] border-b border-border" />
      <div className="mx-auto max-w-[1200px] space-y-8 p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => <Block key={i} className="h-28" />)}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Block className="h-[480px]" />
          <Block className="h-[480px]" />
        </div>
      </div>
    </main>
  );
}
