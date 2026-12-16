/* eslint-disable @typescript-eslint/no-explicit-any -- loose Wikipedia/Wikidata JSON */
/**
 * Measuring only, no data changes: for each top 5 league club season from
 * 2005-06 to 2009-10, does English Wikipedia have a club season page with a
 * squad table of appearances? Those tables could extend the teammate rule
 * ("appeared for the same club in the same season") before 2010-11.
 * Writes pipeline/review/wikipedia-coverage.md. Runs in GitHub Actions.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { TOP5 } from "../apifootball/season";

const WIKI = "https://en.wikipedia.org/w/api.php";
const UA = "FiveASideLink-data-check/1.0 (season coverage)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastCall = 0;
async function wiki(params: Record<string, string>): Promise<any> {
  const url = `${WIKI}?${new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params })}`;
  for (let i = 0; i < 8; i++) {
    const wait = lastCall + 1000 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const r = await fetch(url, { headers: { "user-agent": UA, "api-user-agent": UA } });
    if (r.ok) return r.json();
    const after = Number(r.headers.get("retry-after")) || 10 * (i + 1);
    console.warn(`HTTP ${r.status} from Wikipedia; waiting ${after}s`);
    await sleep(after * 1000);
  }
  throw new Error(`Wikipedia failed: ${url}`);
}

const dash = (s: number) => `${s}–${String(s + 1).slice(2)}`;

/** Words that identify the club in a page title ("Manchester United" -> manchester, united). */
const words = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b(fc|cf|ac|as|ss|sc|afc|club|de|calcio|1\.)\b/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

export async function findPage(club: string, season: number): Promise<string | null> {
  const res = await wiki({
    action: "query",
    list: "search",
    srsearch: `"${dash(season)}" ${club} season`,
    srlimit: "8",
    srnamespace: "0",
  });
  const want = words(club);
  for (const hit of res.query?.search ?? []) {
    const t: string = hit.title;
    const tw = words(t);
    if (t.startsWith(dash(season)) && /season$/i.test(t) && want.some((w) => tw.includes(w)))
      return t;
  }
  return null;
}

/** Players listed in the page's squad statistics / appearances section. */
export function squadTable(wikitext: string): number {
  const sections = wikitext.split(/\n(?===)/);
  let best = 0;
  for (const s of sections) {
    const head = s.split("\n", 1)[0] ?? "";
    if (!/statistic|appearance|squad|player/i.test(head)) continue;
    if (!/(apps|appearances|\{\{\s*(fs|football squad))/i.test(s)) continue;
    const names = new Set(
      [...s.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)]
        .map((m) => m[1]!.trim())
        .filter((n) => !/^(file|image|category):/i.test(n) && /\s/.test(n)),
    );
    best = Math.max(best, names.size);
  }
  return best;
}

const WD = "https://www.wikidata.org/w/api.php";
const LEAGUES: Record<string, string> = {
  "Premier League": "Premier League",
  "La Liga": "La Liga",
  "Serie A": "Serie A",
  Bundesliga: "Bundesliga",
  "Ligue 1": "Ligue 1",
};

async function wd(params: Record<string, string>): Promise<any> {
  const url = `${WD}?${new URLSearchParams({ format: "json", maxlag: "5", ...params })}`;
  for (let i = 0; i < 8; i++) {
    const wait = lastCall + 1000 - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    const r = await fetch(url, { headers: { "user-agent": UA, "api-user-agent": UA } });
    if (r.ok) {
      const body: any = await r.json();
      if (!body.error) return body;
    }
    const after = Number(r.headers.get("retry-after")) || 10 * (i + 1);
    console.warn(`Wikidata busy (HTTP ${r.status}); waiting ${after}s`);
    await sleep(after * 1000);
  }
  throw new Error(`Wikidata failed: ${url}`);
}

/** Wikidata ids for English Wikipedia titles (redirects followed). */
async function qids(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < titles.length; i += 50) {
    const r = await wiki({
      action: "query",
      prop: "pageprops",
      ppprop: "wikibase_item",
      redirects: "1",
      titles: titles.slice(i, i + 50).join("|"),
    });
    const back = new Map<string, string>();
    for (const x of r.query?.normalized ?? []) back.set(x.to, x.from);
    for (const x of r.query?.redirects ?? []) back.set(x.to, back.get(x.from) ?? x.from);
    for (const p of r.query?.pages ?? [])
      if (p.pageprops?.wikibase_item)
        out.set(back.get(p.title) ?? p.title, p.pageprops.wikibase_item);
  }
  return out;
}

/** Clubs in a league season: Wikidata "participating team", else linked football clubs. */
async function clubsOf(leagueSeasonTitle: string): Promise<{ title: string; how: string }[]> {
  const q = (await qids([leagueSeasonTitle])).get(leagueSeasonTitle);
  let ids: string[] = [];
  let how = "wikidata";
  if (q) {
    const e = (await wd({ action: "wbgetentities", ids: q, props: "claims" })).entities[q];
    ids = (e?.claims?.P1923 ?? [])
      .map((c: any) => c.mainsnak?.datavalue?.value?.id)
      .filter(Boolean);
  }
  if (ids.length < 15) {
    how = "page links";
    const r = await wiki({
      action: "parse",
      page: leagueSeasonTitle,
      prop: "links",
      redirects: "1",
    });
    const titles: string[] = (r.parse?.links ?? [])
      .filter((l: any) => l.ns === 0 && l.exists)
      .map((l: any) => l.title);
    const m = await qids(titles);
    const cand = [...new Set(m.values())];
    ids = [];
    for (let i = 0; i < cand.length; i += 50) {
      const es = (
        await wd({ action: "wbgetentities", ids: cand.slice(i, i + 50).join("|"), props: "claims" })
      ).entities;
      for (const [id, e] of Object.entries<any>(es))
        if ((e.claims?.P31 ?? []).some((c: any) => c.mainsnak?.datavalue?.value?.id === "Q476028"))
          ids.push(id);
    }
  }
  const titles: { title: string; how: string }[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const es = (
      await wd({
        action: "wbgetentities",
        ids: ids.slice(i, i + 50).join("|"),
        props: "sitelinks",
        sitefilter: "enwiki",
      })
    ).entities;
    for (const e of Object.values<any>(es))
      if (e.sitelinks?.enwiki?.title) titles.push({ title: e.sitelinks.enwiki.title, how });
  }
  return titles;
}

/** Wikitext of existing pages, by asked title (redirects followed), 20 at a time. */
async function pages(titles: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < titles.length; i += 20) {
    const r = await wiki({
      action: "query",
      prop: "revisions",
      rvprop: "content",
      rvslots: "main",
      redirects: "1",
      titles: titles.slice(i, i + 20).join("|"),
    });
    const back = new Map<string, string>();
    for (const x of r.query?.normalized ?? []) back.set(x.to, x.from);
    for (const x of r.query?.redirects ?? []) back.set(x.to, back.get(x.from) ?? x.from);
    for (const p of r.query?.pages ?? []) {
      const text = p.revisions?.[0]?.slots?.main?.content;
      if (!p.missing && text) out.set(back.get(p.title) ?? p.title, text);
    }
  }
  return out;
}

async function main() {
  const rows: {
    league: string;
    season: number;
    club: string;
    page: string | null;
    players: number;
  }[] = [];
  for (const league of Object.values(TOP5))
    for (let s = 2005; s <= 2009; s++) {
      const clubs = await clubsOf(`${dash(s)} ${LEAGUES[league]}`);
      const want = clubs.map((c) => `${dash(s)} ${c.title.replace(/ \(.*\)$/, "")} season`);
      const found = await pages(want);
      clubs.forEach((c, k) => {
        const text = found.get(want[k]!);
        rows.push({
          league,
          season: s,
          club: c.title,
          page: text ? want[k]! : null,
          players: text ? squadTable(text) : 0,
        });
      });
      console.log(
        `${league} ${dash(s)}: ${clubs.length} clubs (${clubs[0]?.how ?? "-"}), ${found.size} pages`,
      );
    }
  const usable = (r: (typeof rows)[number]) => r.players >= 15;
  const lines = [
    "# Wikipedia club season pages, 2005-06 to 2009-10 (coverage check)",
    "",
    `Club seasons: ${rows.length}; with a page: ${rows.filter((r) => r.page).length}; with a usable squad table (15+ players): ${rows.filter(usable).length}.`,
    "",
    "| League | Seasons | Club seasons | With page | Usable table |",
    "|---|---|---|---|---|",
    ...Object.values(TOP5).map((l) => {
      const r = rows.filter((x) => x.league === l);
      return `| ${l} | 2005-06 to 2009-10 | ${r.length} | ${r.filter((x) => x.page).length} | ${r.filter(usable).length} |`;
    }),
    "",
    "## Every club season",
    "",
    "| League | Season | Club | Page | Players in table |",
    "|---|---|---|---|---|",
    ...rows.map(
      (r) => `| ${r.league} | ${dash(r.season)} | ${r.club} | ${r.page ?? "none"} | ${r.players} |`,
    ),
  ];
  mkdirSync("review", { recursive: true });
  writeFileSync("review/wikipedia-coverage.md", lines.join("\n") + "\n");
  console.log(lines.slice(0, 12).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
