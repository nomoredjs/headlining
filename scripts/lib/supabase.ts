import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase is not configured. Copy .env.example to .env.local and fill it in.");
  }
  return (client = createClient(url, key, { auth: { persistSession: false } }));
}

const PAGE = 1000; // Supabase caps a response at 1000 rows

export async function selectAll<T>(
  table: string,
  columns = "*",
  eq: Record<string, string> = {},
  orderBy = "id",
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await getSupabase()
      .from(table).select(columns).match(eq).order(orderBy).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data as T[]));
    if (data.length < PAGE) return rows;
  }
}

export async function upsertAll(table: string, rows: object[], onConflict: string): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await getSupabase().from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

export interface ScriptArtist {
  id: string;
  slug: string;
  name: string;
  songkick_id: string | null;
  wikipedia_slug: string | null;
  spotify_id: string | null;
}

/** Resolves the CLI target shared by every script: an artist slug or --all. */
export async function getTargets(argv = process.argv.slice(2)): Promise<ScriptArtist[]> {
  const slug = argv.find((a) => !a.startsWith("--"));
  if (!slug && !argv.includes("--all")) throw new Error("Pass an artist slug or --all");
  const artists = await selectAll<ScriptArtist>(
    "artists", "id,slug,name,songkick_id,wikipedia_slug,spotify_id", slug ? { slug } : {}, "slug");
  if (!artists.length) throw new Error(`No artist found for "${slug ?? "--all"}". Run npm run db:seed first.`);
  return artists;
}
