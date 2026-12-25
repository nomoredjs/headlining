import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const USER_AGENT = "headlining-bot/0.1 (artist statistics)";
const MIN_GAP_MS = 2000;
const CACHE_DIR = path.join(process.cwd(), ".cache", "http");

export class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
  }
}

const nextSlot = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET a public page as text: at most one request per host every 2 seconds, on-disk
 * cache, retries for transient failures only. A 403 means the site doesn't want
 * automated visitors, so it is reported and not retried.
 */
export async function fetchText(url: string, { maxAgeHours = 24 } = {}): Promise<string> {
  const file = path.join(CACHE_DIR, createHash("sha1").update(url).digest("hex"));
  try {
    const { mtimeMs } = await fs.stat(file);
    if (Date.now() - mtimeMs < maxAgeHours * 3_600_000) return await fs.readFile(file, "utf8");
  } catch { /* not cached */ }

  const host = new URL(url).host;
  for (let attempt = 1; ; attempt++) {
    const start = Math.max(Date.now(), nextSlot.get(host) ?? 0);
    nextSlot.set(host, start + MIN_GAP_MS);
    await sleep(start - Date.now());

    let failure: Error;
    let wait = attempt * 5000;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) {
        const body = await res.text();
        await fs.mkdir(CACHE_DIR, { recursive: true });
        await fs.writeFile(file, body);
        return body;
      }
      failure = new HttpError(res.status, url);
      if (res.status !== 429 && res.status < 500) throw failure;
      const retryAfter = Number(res.headers.get("retry-after"));
      if (retryAfter > 0) wait = retryAfter * 1000 + 1000;
    } catch (err) {
      if (err instanceof HttpError && err.status !== 429 && err.status < 500) throw err;
      failure = err as Error;
    }
    // A site asking for a long pause gets it: give up rather than knock again early.
    if (attempt === 4 || wait > 120_000) throw failure;
    await sleep(wait);
  }
}
