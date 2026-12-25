import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-6xl font-bold tracking-tight text-accent">404</p>
      <h1 className="mt-3 text-xl font-bold">Not on the lineup</h1>
      <p className="mt-2 font-mono text-xs leading-relaxed text-muted">
        This page doesn&apos;t exist, or the artist hasn&apos;t been scored yet.
      </p>
      <Link href="/" className="mt-6 rounded-md bg-accent px-4 py-2.5 font-mono text-xs font-bold text-black hover:bg-accent-soft">
        Back to the leaderboard
      </Link>
    </main>
  );
}
