import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { foldName } from "./artist-directory";
import { fetchText, HttpError } from "./http";

// English Wikipedia articles are read as pages rather than through the API, which
// robots.txt puts off limits to bots. Everything here except the find/fetch functions
// works on HTML alone, so it can be tested against saved pages.

type Doc = cheerio.CheerioAPI;

export const wikiUrl = (title: string, lang = "en"): string =>
  `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

/** Parses a page and strips what never belongs in extracted text: footnotes, styles, hidden spans. */
export function loadPage(html: string): Doc {
  const $ = cheerio.load(html);
  $("style, script, sup.reference, sup.noprint, .mw-editsection, .sortkey, .navbox, .hatnote style").remove();
  $("span[style*='display:none'], span[style*='display: none']").not(":has(.bday)").remove();
  $("br").replaceWith("\n");
  return $;
}

const clean = (s: string): string =>
  s.replace(/[\u200b\u200e\u200f\ufeff]/g, "").replace(/\[(?:\d+|[a-z]|note \d+|citation needed)\]/gi, "")
    .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- finding the article

export interface Article {
  /** Canonical title as it appears in the URL, e.g. "Fisher_(musician)". */
  slug: string;
  html: string;
  $: Doc;
  wikidataId: string | null;
}

const baseTitle = (slug: string) => slug.replace(/_/g, " ").replace(/\s*\([^)]*\)$/, "");
const MUSIC = /\bDJs?\b|disc jockey|\btechno\b|house music|electronic (dance )?music/i;

const paragraphs = ($: Doc): string[] =>
  $("#mw-content-text p").not("table p, .hatnote p").map((_, p) => clean($(p).text())).get().filter((t) => t.length > 40);

/** Whether the page is about this DJ, as opposed to an ape, an airport or a snooker player. */
export function describesArtist($: Doc, slug: string, name: string): boolean {
  if ($("#disambigbox, .dmbox-disambig, .dmbox-setindex").length) return false;
  if (foldName(baseTitle(slug)) !== foldName(name)) return false;
  return MUSIC.test([$(".shortdescription").first().text(), ...paragraphs($).slice(0, 2)].join(" "));
}

async function fetchArticle(title: string, lang = "en"): Promise<Article | null> {
  let html: string;
  try {
    html = await fetchText(wikiUrl(title, lang));
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) return null;
    throw err;
  }
  const $ = loadPage(html);
  const canonical = $("link[rel=canonical]").attr("href")?.split("/wiki/")[1]?.split("#")[0];
  return {
    slug: canonical ? decodeURIComponent(canonical) : title.replace(/ /g, "_"),
    html,
    $,
    wikidataId: html.match(/"wgWikibaseItemId":\s*"(Q\d+)"/)?.[1] ?? null,
  };
}

/** Entries on a disambiguation page that could be the DJ. */
export function disambiguationLinks($: Doc, name: string): string[] {
  const titles = $("#mw-content-text li").not(".navbox li").filter((_, li) => /\bDJ\b|producer|musician|electronic/i.test($(li).text()))
    .map((_, li) => $(li).find("a[href*='/wiki/']").first().attr("href")?.split("/wiki/")[1]?.split("#")[0]).get();
  return [...new Set(titles.map((t) => decodeURIComponent(t)).filter((t) => foldName(baseTitle(t)) === foldName(name)))];
}

export async function findArticle(name: string, knownSlug?: string | null, lang = "en"): Promise<Article | null> {
  const queue = [...(knownSlug && lang === "en" ? [knownSlug] : []), name,
    ...["DJ", "musician", "record producer", "producer"].map((s) => `${name} (${s})`)];
  const tried = new Set<string>();
  while (queue.length) {
    const title = queue.shift()!.replace(/ /g, "_");
    if (tried.has(title)) continue;
    tried.add(title);
    const page = await fetchArticle(title, lang);
    if (!page) continue;
    if (describesArtist(page.$, page.slug, name)) return page;
    queue.unshift(...disambiguationLinks(page.$, name));
  }
  return null;
}

/** A separate "<Artist> discography" or awards article, if the main one links to it. */
export async function findSubArticle(page: Article, name: string, kind: "discography" | "awards"): Promise<Article | null> {
  const wanted = kind === "discography"
    ? foldName(`${name} discography`) : foldName(`List of awards and nominations received by ${name}`);
  const link = page.$("a[href*='/wiki/']").map((_, a) => page.$(a).attr("href")!.split("/wiki/")[1].split("#")[0]).get()
    .map((t) => { try { return decodeURIComponent(t); } catch { return t; } })
    .find((t) => foldName(t) === wanted);
  const found = link ? await fetchArticle(link) : null;
  // Some of these are redirects straight back to the main article.
  return found && found.slug !== page.slug ? found : null;
}

// ---------------------------------------------------------------- identity

export interface Identity {
  realName: string | null;
  /** "January 18, 1992" */
  born: string | null;
  /** Origin first, then birthplace, each "City, Country". */
  places: string[];
  genres: string[];
  labels: { name: string; current: boolean }[];
  aliases: string[];
  /** Short description plus opening paragraph. */
  lead: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];

/** First full date in a string as YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2}) ([A-Z][a-z]{2,8})\.? (\d{4})\b/) ?? text.match(/\b([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})\b/);
  if (!m) return null;
  const [day, name] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
  const month = MONTHS.findIndex((full) => full.startsWith(name)) + 1;
  const iso = `${m[3]}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return month && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

export const longDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

const COUNTRIES: Record<string, string> = {
  "U.S.": "US", "U.S": "US", USA: "US", "United States": "US", England: "UK", Scotland: "UK", Wales: "UK",
  "Northern Ireland": "UK", "United Kingdom": "UK", "U.K.": "UK", "West Germany": "Germany", "East Germany": "Germany",
  "The Netherlands": "Netherlands",
};

export function formatPlace(text: string): string | null {
  const parts = clean(text).replace(/\([^)]*\)/g, "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1];
  const country = COUNTRIES[last] ?? last;
  return parts.length === 1 ? country : `${parts[0]}, ${country}`;
}

function infoboxCell($: Doc, label: RegExp): cheerio.Cheerio<Element> | null {
  const row = $("table.infobox").first().find("tr").filter((_, tr) => label.test(clean($(tr).children("th").first().text())));
  const cell = row.first().children("td").first() as cheerio.Cheerio<Element>;
  return cell.length ? cell : null;
}

function cellItems($: Doc, cell: cheerio.Cheerio<Element> | null): string[] {
  if (!cell) return [];
  const li = cell.find("li");
  const raw = li.length ? li.map((_, e) => $(e).text()).get() : cell.text().split(/\n(?!\s*\()/);
  const lines = raw.map(clean).filter(Boolean);
  return (lines.length > 1 ? lines : (lines[0] ?? "").split(/,(?![^(]*\))/)).map((s) => clean(s.replace(/[,;]\s*$/, ""))).filter(Boolean);
}

export function parseIdentity($: Doc, name: string): Identity {
  const lead = [clean($(".shortdescription").first().text()), paragraphs($)[0] ?? ""].join(". ");
  const opening = paragraphs($)[0] ?? "";
  const bornCell = infoboxCell($, /^born$/i);

  const members = cellItems($, infoboxCell($, /^members$/i)).map((m) => clean(m.replace(/\([^)]*\)/g, "")));
  const candidates = [
    bornCell?.find(".nickname").first().text(),
    opening.match(/^[^(]*\(born ([A-Z][^;,\d(]+?)[;,]/)?.[1],
    opening.match(/^((?:\p{Lu}[\p{L}'.-]*\s+){1,4}\p{Lu}[\p{L}'-]*)(?=\s*(?:\(|,|is\b|known\b|\[))/u)?.[1],
  ].map((c) => clean((c ?? "").replace(/\([^)]*\)/g, "")).replace(/ (OBE|MBE|CBE)$/, ""));
  const realName = members.length > 1 ? members.join(" & ")
    : candidates.find((c) => c.includes(" ") && foldName(c) !== foldName(name)) ?? null;

  const bday = $("table.infobox .bday").first().text().trim();
  const isoBorn = /^\d{4}-\d\d-\d\d$/.test(bday) ? bday
    : parseDate(opening.match(/\bborn\b([^)]*)/)?.[1] ?? "");

  const origin = infoboxCell($, /^origin$/i)?.text() ?? "";
  let birthplace = bornCell?.find(".birthplace").first().text() ?? "";
  if (bornCell && !birthplace) birthplace = clean(bornCell.text()).split(/\(age.\d+\)/)[1] ?? "";
  const label = infoboxCell($, /^labels?$/i);

  return {
    realName,
    born: members.length > 1 || !isoBorn ? null : longDate(isoBorn),
    places: [origin, birthplace].map(formatPlace).filter((p): p is string => !!p),
    genres: cellItems($, infoboxCell($, /^genres?$/i)),
    labels: cellItems($, label).map((item) => ({
      name: clean(item.replace(/\([^)]*\)/g, "")), current: /present\)/.test(item),
    })).filter((l) => l.name),
    aliases: cellItems($, infoboxCell($, /^also known as$/i)),
    lead,
  };
}

// ---------------------------------------------------------------- tables

interface Cell { text: string; lines: string[]; links: string[]; header: boolean }

const linkTexts = ($: Doc, el: cheerio.Cheerio<Element>): string[] =>
  el.find("a").map((_, a) => clean($(a).text())).get().filter(Boolean);

/** Lays a table out as a full grid: a cell spanning rows or columns appears in every slot it covers. */
export function tableGrid($: Doc, table: Element): Cell[][] {
  const grid: Cell[][] = [];
  const rows = $(table).find("tr").filter((_, tr) => $(tr).closest("table").get(0) === table);
  rows.each((r, tr) => {
    grid[r] ??= [];
    let col = 0;
    $(tr).children("td, th").each((_, el) => {
      while (grid[r][col]) col++;
      const $el = $(el) as cheerio.Cheerio<Element>;
      const items = $el.find("li").filter((_, li) => !$(li).find("li").length).map((_, li) => $(li).text()).get();
      const cell: Cell = {
        text: clean($el.text()),
        lines: (items.length ? items : $el.text().split("\n")).map(clean).filter(Boolean),
        links: linkTexts($, $el),
        header: el.tagName === "th",
      };
      const colspan = Math.min(Math.max(parseInt($el.attr("colspan") ?? "1", 10) || 1, 1), 100);
      const span = parseInt($el.attr("rowspan") ?? "1", 10);
      const rowspan = span === 0 ? rows.length - r : Math.min(span || 1, rows.length - r);
      for (let i = 0; i < rowspan; i++) {
        for (let j = 0; j < colspan; j++) (grid[r + i] ??= [])[col + j] = cell;
      }
      col += colspan;
    });
  });
  return grid;
}

interface Table { columns: string[][]; rows: Cell[][] }

/** Splits a grid into header paths per column (["Peak chart positions", "AUS"]) and body rows. */
function readTable($: Doc, table: Element): Table {
  const grid = tableGrid($, table);
  let head = grid.findIndex((row) => row.some((c) => c && !c.header));
  if (head < 0) head = grid.length;
  const width = Math.max(0, ...grid.map((r) => r.length));
  const columns = Array.from({ length: width }, (_, c) =>
    [...new Set(grid.slice(0, head).map((row) => row[c]?.text ?? ""))].filter(Boolean));
  // A row that is a single cell stretched across the table is a footnote.
  const rows = grid.slice(head).filter((row) => new Set(row).size > 1);
  return { columns, rows };
}

const findColumn = (t: Table, ...patterns: RegExp[]): number => {
  for (const p of patterns) {
    const i = t.columns.findIndex((path) => path.length > 0 && p.test(path[0]));
    if (i >= 0) return i;
  }
  return -1;
};

// ---------------------------------------------------------------- awards

export interface Award { body: string; year: number | null; category: string; nominee: string; won: boolean }

/** Every row with a clear won/nominated result in the page's awards tables. */
export function parseAwards($: Doc): Award[] {
  const awards: Award[] = [];
  let heading = "";
  $("h2, h3, h4, table.wikitable").each((_, el) => {
    if (el.tagName !== "table") {
      heading = clean($(el).text());
      return;
    }
    const t = readTable($, el);
    const result = findColumn(t, /^(result|outcome)/i);
    if (result < 0) return;
    const category = findColumn(t, /^category/i);
    const award = findColumn(t, /^(awards?|association|organi[sz]ation|ceremony)$/i);
    const nominee = findColumn(t, /nomine|^work/i);
    const year = findColumn(t, /^year/i);
    for (const row of t.rows) {
      const outcome = row[result]?.text ?? "";
      const won = /^(won|winner)\b/i.test(outcome);
      if (!won && !/^(nominated|shortlisted|pending)\b/i.test(outcome)) continue;
      awards.push({
        // With no separate category column, "Award" holds the category and the heading names the awards.
        body: category >= 0 && award >= 0 ? row[award]?.text ?? heading : heading,
        year: Number(row[year]?.text.match(/\b(19|20)\d\d\b/)?.[0]) || null,
        category: row[category >= 0 ? category : award]?.text ?? "",
        nominee: row[nominee]?.text ?? "",
        won,
      });
    }
  });
  return awards;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "4 wins (24 nominations)", "1 nomination", or null. Nominations include the wins. */
export function summarizeAwards($: Doc, awards: Award[], kind: "grammy" | "aria"): string | null {
  const name = kind === "grammy" ? /\bgrammy/i : /\bARIA\b/;
  const rows = awards.filter((a) => name.test(a.body) && !/latin/i.test(a.body));
  const wins = rows.filter((a) => a.won).length;
  if (rows.length) {
    if (!wins) return plural(rows.length, "nomination");
    return plural(wins, "win") + (rows.length > wins ? ` (${plural(rows.length, "nomination")})` : "");
  }
  if (kind === "aria") return null;

  // Some articles only mention it in the text, which is enough for a status but not a count.
  const sentences = paragraphs($).flatMap((p) => p.split(/(?<=[a-z\d)"]\.)\s+/))
    .filter((s) => /\bgrammy/i.test(s) && !/latin grammy|grammy[^.]{0,10}-(nominated|winning)/i.test(s));
  if (sentences.some((s) => /\b(won|winning|received)\b[^.]*\bgrammy (award )?for\b/i.test(s))) return "winner";
  return sentences.some((s) => /\bnominat(ed|ion)/i.test(s)) ? "nominated" : null;
}

const shortBody = (body: string): string =>
  /grammy/i.test(body) && !/latin/i.test(body) ? "Grammy"
    : body.replace(/^\d+\w+ Annual /, "").replace(/^(ARIA|APRA) Music Awards$/, "$1 Awards").replace(/Awards$/, "Award");

// ---------------------------------------------------------------- releases

export type ReleaseType = "album" | "ep" | "single" | "remix";

export interface WikiRelease {
  title: string;
  release_type: ReleaseType | null;
  release_year: number | null;
  release_date: string | null;
  label: string | null;
  collaborators: string[];
  chart_positions: Record<string, number>;
  certifications: string[];
  awards: string[];
  is_award_nominated: boolean;
  notable: string | null;
}

interface Context {
  name: string;
  type: ReleaseType | null;
  /** The heading covers more than one kind of release, e.g. "Singles and EPs". */
  mixed: boolean;
  alias: string | null;
  year: number | null;
  labels: Set<string>;
  dashLabels: boolean;
  commaLabels: boolean;
}

const YEAR = "(?:19|20)\\d\\d";
const DASH = /\s+(?:--|[–—-])\s+/;
const REMIX = /\b(re-?mix(es|ed)?|rmx|re-?edit|edit|rework|bootleg|dub|mix|version|reconstruct\w*|retouch|rerub|vip)\b/i;
const FEATURING = /^(?:feat(?:uring|\.)?|ft\.?|with|w\/|collaboration with|vs\.?)\s+/i;

/** What a discography heading says about the releases below it. */
export function classifyHeading(text: string): Pick<Context, "type" | "mixed"> | "skip" | null {
  const t = text.toLowerCase();
  if (/credit|other charted|appearance|guest|production|soundtrack|video|dvd|curated|podcast|award|reference|notes|external|see also|further reading/.test(t)) return "skip";
  const kinds = new Set<ReleaseType>();
  if (/\balbums?\b|long plays|\blps?\b|mixtape|compilation/.test(t)) kinds.add("album");
  if (/\beps?\b|extended play/.test(t)) kinds.add("ep");
  if (/single|charting songs/.test(t)) kinds.add("single");
  if (!kinds.size && /remix/.test(t)) kinds.add("remix");
  // DJ mixes are other people's records, so a section of them isn't a discography.
  if (!/album/.test(t) && /\bmix(es)?\b/.test(t) && !kinds.has("single") && !kinds.has("ep")) return "skip";
  if (!kinds.size) return /discograph|releases|collaborations|^music$/.test(t) ? { type: null, mixed: true } : null;
  return kinds.size > 1 || /mix(es)?\b/.test(t) && !/album/.test(t) && !kinds.has("remix")
    ? { type: null, mixed: true } : { type: [...kinds][0], mixed: false };
}

const mentions = (text: string, name: string) => foldName(text).includes(foldName(name));

/** Splits "A, B & C feat. D" into names, keeping linked names such as "Walker & Royce" whole. */
export function splitNames(text: string, links: string[], self: string): string[] {
  text = text.replace(/\s+presents?\s+.*$/i, "");
  const whole = links.filter((l) => /\s(&|and|x|with)\s|,/i.test(l) && text.includes(l) && !mentions(l, self));
  let masked = text;
  whole.forEach((l, i) => { masked = masked.replace(l, `\u0001${i}\u0001`); });
  return [...new Set(masked
    .split(/\s*,\s*(?:and\s+)?|\s+(?:&|\/|\+|x|×|vs\.?|and(?! the\b)|feat\.?|featuring|ft\.?|Ft\.?|Feat\.?|with|presented [Bb]y)\s+/)
    .map((n) => clean(n.replace(/\u0001(\d+)\u0001/g, (_, i) => whole[Number(i)]).replace(/^[("']+|[)"']+$/g, "").replace(/^the /, "The ")))
    .filter((n) => n && foldName(n) !== foldName(self)))];
}

/** Splits text into plain runs and top-level (...) or [...] groups. */
function groups(text: string): { text: string; bracket: "" | "(" | "[" }[] {
  const out: { text: string; bracket: "" | "(" | "[" }[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") {
      if (depth++ === 0) { out.push({ text: text.slice(start, i), bracket: "" }); start = i + 1; }
    } else if ((c === ")" || c === "]") && depth > 0) {
      if (--depth === 0) { out.push({ text: text.slice(start, i), bracket: text[start - 1] as "(" | "[" }); start = i + 1; }
    }
  }
  if (depth) return [{ text, bracket: "" }];
  out.push({ text: text.slice(start), bracket: "" });
  return out.filter((g) => g.text.trim());
}

interface Parsed {
  title: string;
  year: number | null;
  label: string | null;
  collaborators: string[];
  charts: Record<string, number>;
  alias: string | null;
}

function readCharts(text: string): Record<string, number> {
  const charts: Record<string, number> = {};
  for (const m of text.matchAll(/([A-Z][A-Za-z\d .&/]*?)\)?\s*(?:#|No\. ?)(\d+)/g)) {
    charts[clean(m[1]).replace(/^(Billboard|Chart Peak \(?)\s*/, "")] = Number(m[2]);
  }
  return charts;
}

const cleanLabel = (s: string): string | null =>
  /^(n\/a|no label|free download|mixed)$/i.test(clean(s)) ? null : clean(s.replace(/\s*[–-]?\s*\b[A-Z]{2,}[A-Z]*\d+$/, "").replace(/\((Label|label)\)/, "")
    .replace(/^[\s,_–—-]+|[\s,–—-]+$/g, "").replace(/ (19|20)\d\d$/, "")) || null;

/** Reads a title with its trailing notes: `"Mantra" (with X, Label) (2024)`. */
export function parseTitle(raw: string, links: string[], self: string, opts: { yearKnown: boolean; list: boolean; labels: Set<string> }): Parsed {
  const out: Parsed = { title: "", year: null, label: null, collaborators: [], charts: {}, alias: null };
  const text = clean(raw);
  const quoted = text.match(/^("[^"]+"(?:\s*\/\s*"[^"]+")*)(.*)$/);
  let title = quoted ? quoted[1].replace(/"/g, "") : "";
  let yearSeen = opts.yearKnown;
  let pending: string | null = null;
  const addTitle = (s: string) => { title = clean(`${title} ${s}`); };

  const collab = (s: string) => {
    // "(with Joseph Capriati, Artcore)": the part after the comma is a label if we've seen it as one.
    const at = s.lastIndexOf(",");
    const tail = at > 0 ? clean(s.slice(at + 1)) : "";
    if (tail && opts.labels.has(foldName(tail.split("/")[0]))) {
      out.label = tail;
      s = s.slice(0, at);
    }
    out.collaborators.push(...splitNames(s, links, self));
  };

  const group = (g: string, bracket: string): void => {
    const year = opts.list ? g.match(new RegExp(`^(${YEAR})(?:\\s*[;,]\\s*(.+))?$`)) : null;
    if (year) {
      out.year = Number(year[1]);
      yearSeen = true;
      if (year[2]) group(year[2], bracket);
    } else if (FEATURING.test(g)) collab(g.replace(FEATURING, ""));
    else if (/^as /i.test(g) && !/songwriter|producer/i.test(g)) out.alias = g.slice(3);
    else if (/^(from |free download)/i.test(g)) return;
    else if (/#\d/.test(g)) Object.assign(out.charts, readCharts(g));
    else if (bracket === "[") out.label = cleanLabel(g);
    else if (REMIX.test(g) || /soundtrack/i.test(g)) addTitle(`(${g})`);
    else if (mentions(g, self) && /\b(vs|and|with)\b|&/i.test(g)) collab(g);
    else {
      if (pending) addTitle(`(${pending})`);
      pending = g;
    }
  };

  for (const g of groups(quoted ? quoted[2] : text)) {
    if (g.bracket) {
      group(clean(g.text), g.bracket);
      continue;
    }
    const run = clean(g.text);
    if (!quoted && !title && !pending) title = run;
    else if (/^(featuring|feat\.?|ft\.?|with)\s/i.test(run)) {
      const [names, ...label] = run.split(/, (?=[^,]+$)/);
      if (opts.list && label.length) {
        out.collaborators.push(...splitNames(names.replace(FEATURING, ""), links, self));
        out.label = cleanLabel(label[0]);
      } else collab(run.replace(FEATURING, ""));
    } else if (opts.list && /^[,_–—-]/.test(run)) out.label = cleanLabel(run) ?? out.label;
    else if (opts.list && new RegExp(`^${YEAR}$`).test(run)) out.year = Number(run);
    else if (!quoted) {
      if (pending) { addTitle(`(${pending})`); pending = null; }
      addTitle(run);
    }
  }
  if (pending) {
    if (opts.list && yearSeen && !out.label) out.label = cleanLabel(pending);
    else if (!opts.list || !yearSeen || !quoted) addTitle(`(${pending})`);
  }
  out.title = clean(title).replace(/^['"]|(?<=\bEP)'$/g, "").replace(/[\s,–—-]+$/, "").replace(/^([^"]*)"([^"]*)$/, "$1$2");
  out.collaborators = [...new Set(out.collaborators)];
  return out;
}

const emptyRelease = (): WikiRelease => ({
  title: "", release_type: null, release_year: null, release_date: null, label: null, collaborators: [],
  chart_positions: {}, certifications: [], awards: [], is_award_nominated: false, notable: null,
});

const typeFor = (title: string, quoted: boolean, ctx: Context): ReleaseType | null =>
  ctx.type !== "remix" && /\bE\.?P\b\.?(?: (?:part|vol)\b.*)?\)?$/i.test(title) ? "ep"
    : ctx.type ?? (quoted ? "single" : null);

function parseItem(raw: string, links: string[], ctx: Context): WikiRelease | null {
  let text = clean(raw);
  if (/^(various|v\.? ?a\.?)\b/i.test(text.replace(/^\d{4}:? /, ""))) return null;
  if (/\bDVD\b/.test(text) || (ctx.mixed && /\bcompilation\b/i.test(text))) return null;

  const r = emptyRelease();
  const prefix = text.match(new RegExp(`^(${YEAR})\\s*[:–-]?\\s+(.+)$`));
  if (prefix) text = prefix[2];
  r.release_year = prefix ? Number(prefix[1]) : ctx.year;

  // Chart peaks tacked on the end: ` – UK No.23`, `. Chart Peak (AUS) #88`
  const tail = text.match(/(?:\s+[–-]\s+|\.\s+)((?:Chart Peak \()?[A-Z][A-Za-z ]*\)?\s*(?:No\. ?|#)\d+)\s*$/);
  if (tail) {
    Object.assign(r.chart_positions, readCharts(tail[1]));
    text = text.slice(0, tail.index);
  }
  // "Title, Label, 2017."
  const suffix = text.match(new RegExp(`^(.+), (${YEAR})\\.?$`));
  if (suffix && !prefix) {
    text = suffix[1];
    r.release_year = Number(suffix[2]);
  }

  // "Artist – Title" or "Title – Label"?
  let artist = "";
  const quote = text.indexOf('"');
  const before = quote > 0 ? text.slice(0, quote).match(/^(.*?)\s*(?:--|[–—-])\s*$/) : null;
  if (before) {
    artist = before[1];
    text = text.slice(quote);
  } else if (quote !== 0 && DASH.test(text)) {
    let [left, ...rest] = text.split(DASH);
    const isArtist = mentions(left, ctx.name) && !/\b[EL]P$/.test(left)
      && (!ctx.dashLabels || rest.length > 1 || foldName(left) === foldName(ctx.name));
    if (ctx.dashLabels && rest.length > 1 && !/[()[\]]/.test(rest[rest.length - 1]) && !REMIX.test(rest[rest.length - 1])) r.label = cleanLabel(rest.pop()!);
    // "Title – Artist – Label"
    if (r.label && !isArtist && mentions(rest[0], ctx.name) && !REMIX.test(rest[0])) [left, rest] = [rest[0], [left]];
    if (ctx.type === "remix" || isArtist || r.label) {
      artist = left;
      text = rest.join(" – ").replace(/^[^"()]+(?=")/, "");
    } else if (ctx.dashLabels || / -- /.test(text)) {
      r.label = cleanLabel(rest[0]);
      text = left;
    }
  }
  if (!artist && quote !== 0 && ctx.commaLabels && !r.label) {
    const m = text.match(/^(.+), ([^,]+)$/);
    if (m) {
      text = m[1];
      r.label = cleanLabel(m[2]);
    }
    const guest = text.match(/^(.+ EP) with (.+)$/);
    if (guest) text = `${guest[1]} (with ${guest[2]})`;
  }

  const p = parseTitle(text, links, ctx.name, { yearKnown: !!prefix, list: true, labels: ctx.labels });
  if (!p.title) return null;
  const isRemix = ctx.type === "remix" || (!!artist && !mentions(artist, ctx.name) && REMIX.test(p.title));

  // `"Title" (X Remix) - Original Artist`
  if (isRemix && !artist && !ctx.dashLabels && /\)\s+[–-]\s+[^()]+(\(\d{4}\))?$/.test(text) && p.label) {
    artist = p.label;
    p.label = null;
  }

  r.title = p.title;
  r.release_year = p.year ?? r.release_year;
  r.label = p.label ?? r.label;
  r.collaborators = p.collaborators;
  Object.assign(r.chart_positions, p.charts);
  if (isRemix) {
    const [song, ...version] = r.title.split(" – ");
    r.title = version.length ? `${song} (${version.join(" – ")})` : song;
    if (!REMIX.test(r.title) && !mentions(r.title, ctx.name)) r.title += " (Remix)";
    // A remix by the original artist is theirs, not ours.
    if (artist && !mentions(artist, ctx.name) && r.title.includes(`(${artist} `)) return null;
    r.release_type = "remix";
    r.notable = artist && !mentions(artist, ctx.name) ? `Original by ${artist}` : null;
  } else {
    r.release_type = typeFor(r.title, quote >= 0, ctx);
    if (artist) r.collaborators = [...new Set([...splitNames(artist, links, ctx.name), ...r.collaborators])];
  }
  const alias = p.alias ?? ctx.alias;
  if (alias && !r.notable) r.notable = `Released as ${alias}`;
  return r;
}

function chartColumns(t: Table): { index: number; name: string }[] {
  return t.columns.flatMap((path, index) => {
    if (!/peak|chart/i.test(path[0] ?? "")) return [];
    const name = clean(path[path.length - 1].replace(/^peak(?: chart positions?)?\s*/i, "").replace(/\/ /g, "/").replace(/\.$/, ""));
    return name && !/^chart/i.test(name) ? [{ index, name }] : [];
  });
}

const formatCert = (line: string): string => {
  const m = line.match(/^([^:]+):\s*(.+)$/);
  return m ? `${clean(m[2])} (${clean(m[1])})` : line;
};

function parseTable($: Doc, table: Element, ctx: Context): WikiRelease[] {
  const t = readTable($, table);
  const title = findColumn(t, /^(title|song|single|album title|name)$/i);
  if (title < 0) return [];
  const year = findColumn(t, /^year/i);
  const details = findColumn(t, /details/i);
  const label = findColumn(t, /^label/i);
  const artist = findColumn(t, /artist/i);
  const cert = findColumn(t, /certif/i);
  const kind = findColumn(t, /^release type/i);
  const charts = chartColumns(t);

  return t.rows.flatMap((row) => {
    const cell = row[title];
    if (!cell?.text || /denotes/.test(cell.text)) return [];
    const p = parseTitle(cell.text, cell.links, ctx.name, { yearKnown: false, list: false, labels: ctx.labels });
    if (!p.title) return [];
    const r = emptyRelease();
    r.title = p.title;
    r.collaborators = p.collaborators;

    const info = details >= 0 ? row[details]?.text ?? "" : "";
    const released = info.match(/Released:\s*(.*?)(?=\s*(?:Labels?|Formats?):|$)/)?.[1] ?? "";
    r.release_date = parseDate(released);
    r.release_year = Number((year >= 0 ? row[year]?.text ?? "" : released).match(new RegExp(`\\b${YEAR}\\b`))?.[0]) || ctx.year;
    const named = label >= 0 ? row[label]?.text : info.match(/Labels?:\s*(.*?)(?=\s*(?:Released|Formats?):|$)/)?.[1];
    r.label = cleanLabel((named ?? "").replace(/\s*\([^)]*\d[^)]*\)$/, ""));

    for (const { index, name } of charts) {
      const peak = row[index]?.text.match(/^(\d+)$/);
      if (peak) r.chart_positions[name] = Number(peak[1]);
    }
    if (cert >= 0) r.certifications = (row[cert]?.lines ?? []).filter((l) => /gold|platinum|silver|diamond/i.test(l)).map(formatCert);

    const by = artist >= 0 ? row[artist] : null;
    r.release_type = typeFor(r.title, cell.text.startsWith('"'), ctx);
    if (kind >= 0 && /single/i.test(row[kind]?.text ?? "")) r.release_type = "single";
    if (r.release_type === "remix") {
      if (!REMIX.test(r.title)) r.title += " (Remix)";
      if (by?.text && !mentions(by.text, ctx.name)) r.notable = `Original by ${by.text}`;
    } else if (by?.text) {
      r.collaborators = [...new Set([...splitNames(by.text, by.links, ctx.name), ...r.collaborators])];
    }
    if (!r.notable && ctx.alias) r.notable = `Released as ${ctx.alias}`;
    return [r];
  });
}

const TYPE_ORDER: (ReleaseType | null)[] = ["album", "ep", "single", "remix", null];
const SUFFIX = { album: "album", ep: "EP", single: "single", remix: "remix" };

/** One row per title: repeats merge, and a single named after its album or EP keeps the plain title. */
function dedupe(found: WikiRelease[]): WikiRelease[] {
  const byKey = new Map<string, WikiRelease>();
  const sorted = [...found].sort((a, b) => TYPE_ORDER.indexOf(a.release_type) - TYPE_ORDER.indexOf(b.release_type));
  for (const r of sorted) {
    const key = foldName(r.title) || r.title;
    const seen = byKey.get(key);
    if (!seen) {
      byKey.set(key, r);
    } else if (seen.release_type === r.release_type || !r.release_type) {
      seen.release_year = Math.min(seen.release_year ?? Infinity, r.release_year ?? Infinity);
      if (!Number.isFinite(seen.release_year)) seen.release_year = null;
      seen.label ??= r.label;
      seen.collaborators = [...new Set([...seen.collaborators, ...r.collaborators])];
      seen.chart_positions = { ...r.chart_positions, ...seen.chart_positions };
      if (!seen.certifications.length) seen.certifications = r.certifications;
    } else {
      byKey.delete(key);
      if (seen.release_type) seen.title = `${seen.title} (${SUFFIX[seen.release_type]})`;
      byKey.set(foldName(seen.title), seen);
      byKey.set(key, r);
    }
  }
  return [...byKey.values()];
}

const HEADLINE_AWARDS = ["Grammy", "ARIA Award", "Brit Award", "Juno Award"];

function applyAwards(releases: WikiRelease[], awards: Award[], name: string): void {
  // An award for the artist isn't one for their self-titled album.
  const works = awards.filter((a) => foldName(a.nominee) !== foldName(name));
  for (const r of releases) {
    const plain = foldName(r.title.replace(/ \((album|EP|single)\)$/, ""));
    const mine = works.filter((a) => {
      const names = [...a.nominee.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      if (names.length) return names.some((n) => foldName(n) === plain) && !(r.release_type !== "remix" && /remix\)/i.test(a.nominee));
      return foldName(a.nominee) === plain;
    });
    r.is_award_nominated = mine.length > 0;
    r.awards = mine.filter((a) => a.won).map((a) => `${shortBody(a.body)}${a.year ? ` ${a.year}` : ""}: ${a.category}`);

    const rank = (a: Award) => {
      const i = HEADLINE_AWARDS.indexOf(shortBody(a.body));
      if (i >= 0) return a.won ? i : i === 0 ? 4 : 10 + i;
      return a.won ? 5 : 15;
    };
    const best = [...mine].sort((a, b) => rank(a) - rank(b))[0];
    const [chart, peak] = Object.entries(r.chart_positions).sort((a, b) => a[1] - b[1])[0] ?? [];
    const level = (c: string) => (/diamond/i.test(c) ? 1000 : /platinum/i.test(c) ? 100 : /gold/i.test(c) ? 10 : 1) * (parseInt(c, 10) || 1);
    const cert = [...r.certifications].sort((a, b) => level(b) - level(a))[0];
    const facts = [best && `${shortBody(best.body)} ${best.won ? "winner" : "nominee"}`, chart && `${chart} #${peak}`, cert].filter(Boolean);
    if (facts.length) r.notable = facts.join(", ");
  }
}

/**
 * Every release in an article: the Discography section of an artist page, or all of a
 * separate "<Artist> discography" page (`whole`).
 */
export function parseReleases($: Doc, name: string, { whole = false, awards = [] as Award[], labels = [] as string[] } = {}): WikiRelease[] {
  const found: WikiRelease[] = [];
  const known = new Set(labels.map(foldName));
  const reset = { type: null, mixed: true, alias: null, year: null };
  let ctx: Context = { name, ...reset, labels: known, dashLabels: false, commaLabels: false };
  let active = whole;
  let skip = false;
  let alias: string | null = null;
  // Unclassified subheadings ("2014–2016") inherit from the heading above them.
  let kinds: { level: number; kind: ReturnType<typeof classifyHeading> }[] = [];

  // An act linked once is often plain text further down, so names are matched page-wide.
  const links = [...new Set(linkTexts($, $("#mw-content-text") as unknown as cheerio.Cheerio<Element>))].sort((a, b) => b.length - a.length);
  const items = ($list: cheerio.Cheerio<Element>) => $list.children("li").map((_, li) => {
    const copy = $(li).clone();
    copy.find("ul, ol").remove();
    return { text: clean(copy.text()), links };
  }).get().filter((i) => i.text);

  const nodes = $("#mw-content-text").find("h2, h3, h4, h5, dt, p, ul, ol, table.wikitable")
    .filter((_, el) => !$(el).parents("table, li, .hatnote, .reflist, .navbox, .sidebar, #toc").length);

  // Whether plain "Title, Label" is this article's style, judged over the whole article.
  let commas = 0;
  let plain = 0;
  let inside = whole;
  nodes.each((_, el) => {
    if (el.tagName === "h2") inside = whole || /discograph|^releases$/i.test(clean($(el).text()));
    if (!inside || !/^[uo]l$/.test(el.tagName)) return;
    for (const { text } of items($(el) as cheerio.Cheerio<Element>)) {
      if (/["()]/.test(text)) continue;
      plain++;
      if (/^.+, [^,]+$/.test(text)) commas++;
    }
  });
  const commaLabels = plain > 0 && commas / plain >= 0.8;

  nodes.each((_, el) => {
    const $el = $(el) as cheerio.Cheerio<Element>;
    const tag = el.tagName;
    const text = clean($el.text());
    const isHeading = /^h\d$/.test(tag);
    if (tag === "h2") {
      active = whole ? !/reference|notes|external|see also|further/i.test(text) : /discograph|^releases$/i.test(text);
      alias = null;
    }
    if (!active) return;

    if (isHeading || tag === "dt" || tag === "p") {
      if (!isHeading && new RegExp(`^${YEAR}$`).test(text)) {
        ctx = { ...ctx, year: Number(text) };
        return;
      }
      if (tag === "p" && text.length > 60 && !/following (albums|singles|EPs)/i.test(text)) return;
      const as = isHeading ? text.match(/^As (.+)$/)?.[1] : null;
      if (as) alias = foldName(as) === foldName(name) ? null : as;
      const own = classifyHeading(tag === "p" && text.length > 60 ? "albums" : text);
      if (own === null && !isHeading) return;
      const level = isHeading ? Number(tag[1]) : 9;
      kinds = kinds.filter((k) => k.level < level);
      const kind = own ?? kinds.at(-1)?.kind ?? null;
      if (kind) kinds.push({ level, kind });
      skip = kind === "skip";
      ctx = { ...ctx, ...reset, ...(kind && kind !== "skip" ? kind : {}), alias };
      return;
    }
    if (skip) return;

    if (tag === "table") {
      found.push(...parseTable($, el, ctx));
      return;
    }
    const list = items($el);
    const dashed = list.filter((i) => DASH.test(i.text) && !mentions(i.text.split(DASH)[0].replace(/ [EL]P$/, ""), name)).length;
    const listCtx = { ...ctx, commaLabels, dashLabels: list.length > 2 && dashed / list.length >= 0.7 };
    for (const item of list) {
      const r = parseItem(item.text, item.links, listCtx);
      if (r) found.push(r);
      if (r?.label) known.add(foldName(r.label.split("/")[0]));
    }
  });

  const releases = dedupe(found);
  applyAwards(releases, awards, name);
  return releases;
}

// ---------------------------------------------------------------- Wikidata

export interface WikidataFacts {
  instagram: string | null;
  instagramFollowers: number | null;
  born: string | null;
  birthplaceId: string | null;
}

interface Snak { datavalue?: { value: unknown } }
interface Claim { mainsnak: Snak; rank: string; qualifiers?: Record<string, Snak[]> }
interface Entity { labels?: Record<string, { value: string }>; claims?: Record<string, Claim[]> }

const FOLLOWERS_MAX_AGE_DAYS = 548;

export function parseWikidata(entity: Entity, now = new Date()): WikidataFacts {
  const claims = (p: string): Claim[] => {
    const all = (entity.claims?.[p] ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak.datavalue);
    const preferred = all.filter((c) => c.rank === "preferred");
    return preferred.length ? preferred : all;
  };
  const only = (p: string): unknown => (claims(p).length === 1 ? claims(p)[0].mainsnak.datavalue?.value : null);

  const birth = only("P569") as { time: string; precision: number } | null;
  // Follower counts cover every network. Only those tied to an Instagram username count here.
  const followers = (entity.claims?.P8687 ?? []).filter((c) => c.rank !== "deprecated" && c.qualifiers?.P2003).map((c) => ({
    count: Number((c.mainsnak.datavalue?.value as { amount: string } | undefined)?.amount),
    at: Date.parse(((c.qualifiers?.P585?.[0]?.datavalue?.value as { time: string } | undefined)?.time ?? "").slice(1)),
  })).filter((f) => f.count > 0 && now.getTime() - f.at < FOLLOWERS_MAX_AGE_DAYS * 86_400_000).sort((a, b) => b.at - a.at);

  return {
    instagram: only("P2003") as string | null,
    instagramFollowers: followers[0]?.count ?? null,
    born: birth?.precision === 11 ? longDate(birth.time.slice(1, 11)) : null,
    birthplaceId: (only("P19") as { id: string } | null)?.id ?? null,
  };
}

async function fetchEntity(id: string): Promise<Entity> {
  const { entities } = JSON.parse(await fetchText(`https://www.wikidata.org/wiki/Special:EntityData/${id}.json`));
  return Object.values(entities as Record<string, Entity>)[0];
}

export const fetchWikidata = async (id: string): Promise<WikidataFacts> => parseWikidata(await fetchEntity(id));

/** "City, Country" for a Wikidata place. */
export async function fetchPlace(id: string): Promise<string | null> {
  const place = await fetchEntity(id);
  const countries = (place.claims?.P17 ?? []).filter((c) => c.rank !== "deprecated");
  const current = countries.find((c) => c.rank === "preferred") ?? (countries.length === 1 ? countries[0] : undefined);
  const countryId = (current?.mainsnak.datavalue?.value as { id: string } | undefined)?.id;
  const country = countryId ? (await fetchEntity(countryId)).labels?.en?.value : null;
  return place.labels?.en && country ? formatPlace(`${place.labels.en.value}, ${country}`) : null;
}
