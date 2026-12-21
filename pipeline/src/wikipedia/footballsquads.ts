/**
 * Fill the last pre-2010 gaps from FootballSquads (footballsquads.com), for the
 * club seasons no Wikipedia has a squad list for. Their terms allow
 * non-commercial use with credit ("Source of Material is
 * http://www.footballsquads.com . Material: © FootballSquads.com, 1999 - , All
 * Rights Reserved"); the game shows that credit. Commercial use would need
 * their written permission (info@footballsquads.com): every season from here
 * is marked "footballsquads:" so it can be taken out.
 *
 * Only the missing club seasons' pages are read, one every 4 seconds, and
 * saved in .cache. A player counts only when their date of birth matches one
 * of our players exactly and their names share a word. Players under "no
 * longer at this club" are left out: the page doesn't say when they left, and
 * some were out on loan all season.
 *
 * Writes raw/squads-footballsquads.json (same shape as wiki-squads.json; only
 * player ids are kept) and review/pre-2010-footballsquads.md, and rewrites
 * review/pre-2010-squads.md with every source together.
 * Run: pnpm --filter @cylt/pipeline squads:fs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz, RAW_DIR } from "../wikidata/raw";
import { loadWikiSquads, loadWikipediaSquads } from "./merge";
import { dash } from "./season-coverage";
import type { WikiSquad, WikiSquadsFile } from "./squads";
import { MIN_PLAYERS, reportMarkdown, usable } from "./squads";

const BASE = "https://footballsquads.hosting7.idnet.net";
const CACHE = ".cache/footballsquads";
const LEAGUE: Record<string, { country: string; index: string }> = {
  "La Liga": { country: "spain", index: "spalali.htm" },
  "Ligue 1": { country: "france", index: "fralig1.htm" },
  Bundesliga: { country: "germany", index: "gerbun.htm" },
  "Serie A": { country: "italy", index: "serie.htm" },
  "Premier League": { country: "england", index: "engprem.htm" },
};
/** Our club name -> the name FootballSquads uses, where words alone don't match. */
const FS_NAME: Record<string, string> = {
  "Racing de Santander": "Racing Santander",
  "Recreativo de Huelva": "Recreativo Huelva",
  "Real Murcia CF": "Murcia",
  "Real Valladolid": "Valladolid",
  "RC Strasbourg Alsace": "Strasbourg",
  "CS Sedan Ardennes": "Sedan",
};
const GENERIC = new Set([
  "fc",
  "cf",
  "cd",
  "ca",
  "ud",
  "rcd",
  "ac",
  "aj",
  "as",
  "es",
  "us",
  "osc",
  "lorraine",
  "alsace",
  "ardennes",
  "real",
  "club",
  "de",
  "le",
  "la",
]);

export const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ");
const words = (s: string, skip: Set<string>) =>
  new Set(
    plain(s)
      .split(/\s+/)
      .filter((w) => w.length > 1 && !skip.has(w)),
  );

/** The club's link on the league page: the one name that shares a word with ours. */
export function clubLink(wikiClub: string, links: [string, string][]): string | null {
  const mine = words(FS_NAME[wikiClub] ?? wikiClub.replace(/ \(.*\)$/, ""), GENERIC);
  const hit = links.filter(([, name]) => [...words(name, GENERIC)].some((w) => mine.has(w)));
  return hit.length === 1 ? hit[0]![0] : null;
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Squad rows (name, date of birth "dd-mm-yy" or null), up to "no longer at this club". */
export function squadRows(page: string): { name: string; born: string | null }[] {
  const cut = page.search(/no longer at this club/i);
  const html = cut === -1 ? page : page.slice(0, cut);
  const out: { name: string; born: string | null }[] = [];
  for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => decode(m[1]!));
    if (cells.length < 6 || !cells[1] || cells[1] === "Name") continue;
    out.push({
      name: cells[1],
      born: cells.slice(2, 8).find((c) => /^\d\d-\d\d-\d\d$/.test(c)) ?? null,
    });
  }
  return out;
}

const SKIP_NAME = new Set(["dos", "das", "del", "los", "van", "von", "der", "des", "de", "da"]);
const nameWords = (s: string) =>
  new Set(
    plain(s)
      .split(/\s+/)
      .filter((w) => w.length > 2 && !SKIP_NAME.has(w)),
  );

/** "21-04-79" -> "1979-04-21" (players in these squads were born 1955 to 2005). */
export function isoBirth(born: string): string {
  const [d, m, y] = born.split("-");
  const yy = Number(y);
  return `${yy > 20 ? 1900 + yy : 2000 + yy}-${m}-${d}`;
}

/** Our player with that exact birth date whose name shares a word; none or several = null. */
export function matchPlayer(
  name: string,
  born: string | null,
  byBirth: Map<string, { id: string; name: string }[]>,
): string | null {
  if (!born) return null;
  const mine = nameWords(name);
  const hit = (byBirth.get(isoBirth(born)) ?? []).filter((p) =>
    [...nameWords(p.name)].some((w) => mine.has(w)),
  );
  return hit.length === 1 ? hit[0]!.id : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A page's text, saved; one request every 4 seconds. */
async function page(path: string): Promise<string> {
  const file = `${CACHE}/${path.replace(/\//g, "_")}`;
  if (existsSync(file)) return readFileSync(file, "utf8");
  await sleep(4000);
  const r = await fetch(`${BASE}/${path}`, { headers: { "User-Agent": "fiveasidelink-data/1.0" } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const text = await r.text();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, text);
  return text;
}

async function main() {
  const both = loadWikipediaSquads();
  if (!both) throw new Error("Run wiki:squads first");
  const gaps = both.squads.filter((s) => !usable(s) && LEAGUE[s.league]);
  console.log(`${gaps.length} club seasons to look for on FootballSquads`);

  const byBirth = new Map<string, { id: string; name: string }[]>();
  for (const p of loadGz<RawPlayer[]>("players.json.gz"))
    if (p.birth && p.name)
      byBirth.set(p.birth, [...(byBirth.get(p.birth) ?? []), { id: p.id, name: p.name! }]);

  const found: WikiSquad[] = [];
  for (const g of gaps) {
    const { country, index } = LEAGUE[g.league]!;
    const dir = `${country}/${g.season}-${g.season + 1}`;
    const links = [
      ...(await page(`${dir}/${index}`)).matchAll(/href="([a-z0-9]+\/[^"]+\.htm)">\s*([^<]+)</gi),
    ].map((m) => [m[1]!, decode(m[2]!)] as [string, string]);
    const link = clubLink(g.wikiClub, links);
    if (!link) {
      console.log(`no FootballSquads page: ${g.wikiClub} ${dash(g.season)}`);
      continue;
    }
    const rows = squadRows(await page(`${dir}/${link}`));
    const players = [
      ...new Set(
        rows.map((r) => matchPlayer(r.name, r.born, byBirth)).filter((q): q is string => !!q),
      ),
    ];
    found.push({
      ...g,
      page: `footballsquads:${BASE}/${dir}/${link}`,
      players,
      unmatched: rows.length - players.length,
    });
  }

  const out: WikiSquadsFile = {
    meta: {
      built: new Date().toISOString().slice(0, 10),
      rule: "Club seasons no Wikipedia has a squad list for, from FootballSquads (named in the squad; players who left are left out; matched by exact date of birth and name).",
      source:
        "Source of Material is http://www.footballsquads.com . Material: © FootballSquads.com, 1999 - , All Rights Reserved. Non-commercial use; only player ids are kept.",
    },
    squads: found.filter(usable),
  };
  writeFileSync(new URL("squads-footballsquads.json", RAW_DIR), JSON.stringify(out) + "\n");
  const lines = [
    "# Pre-2010 gaps filled from FootballSquads",
    "",
    `Built ${out.meta.built}. ${gaps.length} club seasons missing from Wikipedia, ${found.length} have a FootballSquads page, ${out.squads.length} have ${MIN_PLAYERS}+ of our players. ${out.meta.source}`,
    "",
    "| Season | Club | Page | Players |",
    "|---|---|---|---|",
    ...found.map(
      (s) =>
        `| ${dash(s.season)} | ${s.wikiClub} | ${s.page!.replace("footballsquads:", "")} | ${s.players.length}${usable(s) ? "" : " (too few)"} |`,
    ),
    "",
  ];
  writeFileSync("review/pre-2010-footballsquads.md", lines.join("\n"));
  writeFileSync("review/pre-2010-squads.md", reportMarkdown(loadWikiSquads()!));
  console.log(reportMarkdown(loadWikiSquads()!).split("\n").slice(0, 14).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
