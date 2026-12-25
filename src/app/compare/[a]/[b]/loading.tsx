export default function Loading() {
  return (
    <main aria-busy="true" className="mx-auto max-w-[1200px] animate-pulse px-4 py-6 sm:px-6">
      <span role="status" className="sr-only">Loading</span>
      <div className="mb-4 h-7 w-64 rounded bg-surface-hover" />
      <div className="h-16 rounded-md bg-surface" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
        <div className="h-44 rounded-xl bg-surface" />
        <div className="h-44 rounded-xl bg-surface" />
      </div>
      <div className="mt-4 h-28 rounded-xl bg-surface" />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="h-96 rounded-xl bg-surface" />
        <div className="h-96 rounded-xl bg-surface" />
      </div>
    </main>
  );
}
