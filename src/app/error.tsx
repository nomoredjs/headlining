"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <h1 className="text-xl font-bold">The data didn&apos;t load</h1>
      <p className="mt-2 font-mono text-xs leading-relaxed text-muted">
        Something failed while building this page. It is often temporary.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 rounded-md bg-accent px-4 py-2.5 font-mono text-xs font-bold text-black hover:bg-accent-soft"
      >
        Try again
      </button>
    </main>
  );
}
