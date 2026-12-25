// Refreshes everything for one artist or all of them, then rescores.
//   npm run pipeline -- dom-dolla
//   npm run pipeline -- --all
import { spawn } from "node:child_process";
import path from "node:path";
import { getSupabase, getTargets } from "./lib/supabase";

const STEPS = [
  { name: "Gigs", script: "scrape-songkick" },
  { name: "Club residencies", script: "import-residencies" },
  { name: "US and Canada calendars", script: "scrape-19hz" },
  { name: "Festival lineups", script: "enrich-lineups" },
  { name: "Missing coordinates", script: "backfill-geocode" },
  { name: "Artist details", script: "scrape-artist-meta" },
  { name: "Streaming and followers", script: "scrape-streaming" },
  { name: "Releases", script: "scrape-releases" },
  { name: "Scores", script: "compute-scores" },
];

// Runs node directly rather than npx, which can't be spawned on Windows without a shell.
const run = (script: string, args: string[]) =>
  new Promise<number>((resolve) => {
    const file = path.join("scripts", `${script}.ts`);
    const child = spawn(process.execPath, ["--import", "tsx", file, ...args], { stdio: "inherit" });
    child.on("error", (err) => {
      console.error(err.message);
      resolve(1);
    });
    child.on("close", (code) => resolve(code ?? 1));
  });

async function count(table: "gigs" | "releases", artistIds: string[], missingCoords = false) {
  let query = getSupabase().from(table).select("id", { count: "exact", head: true }).in("artist_id", artistIds);
  if (missingCoords) query = query.is("venue_lat", null);
  const { count: total, error } = await query;
  if (error) throw new Error(`${table}: ${error.message}`);
  return total ?? 0;
}

async function main() {
  const args = process.argv.slice(2);
  const ids = (await getTargets(args)).map((a) => a.id);
  const target = args.find((a) => !a.startsWith("--")) ?? "--all";
  const gigsBefore = await count("gigs", ids);

  const failed: string[] = [];
  for (const [i, step] of STEPS.entries()) {
    console.log(`\n=== ${i + 1}/${STEPS.length} ${step.name}`);
    if ((await run(step.script, [target])) !== 0) failed.push(step.name);
  }

  const gigs = await count("gigs", ids);
  console.log(`\n=== Done
Artists   ${ids.length}
Gigs      ${gigs} (${gigs - gigsBefore} new, ${await count("gigs", ids, true)} without coordinates)
Releases  ${await count("releases", ids)}`);
  if (failed.length) {
    console.error(`Finished with problems in: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
