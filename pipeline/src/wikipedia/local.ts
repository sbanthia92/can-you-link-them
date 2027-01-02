/**
 * Fill pre-2010 gaps from the league's own Wikipedia (French for Ligue 1 to
 * begin with). For each club season that English Wikipedia can't give
 * (raw/wiki-squads.json), find the local season page ("Saison 2005-2006 du
 * Toulouse Football Club"), read its squad sections with that language's
 * rules, and keep the linked players in our player list.
 *
 * Writes raw/wiki-squads-local.json (same shape as wiki-squads.json; page is
 * "fr:<title>") and review/pre-2010-local-<lang>.md (what each language added), and
 * rewrites review/pre-2010-squads.md with both sources together.
 * Run: pnpm --filter @cylt/pipeline wiki:local [-- --lang fr]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { RawPlayer } from "../wikidata/raw";
import { loadGz, RAW_DIR } from "../wikidata/raw";
import { combineSquads } from "./merge";
import { dash, pages, wd, wiki } from "./season-coverage";
import type { SectionRules, WikiSquad, WikiSquadsFile } from "./squads";
import {
  CA_RULES,
  FR_RULES,
  IT_RULES,
  MIN_PLAYERS,
  cached,
  clubWords,
  lookupIds,
  reportMarkdown,
  save,
  squadPlayers,
  usable,
} from "./squads";

export interface LocalWiki {
  lang: string;
  /** Leagues whose gaps this Wikipedia fills. */
  leagues: string[];
  /**
   * How season pages are named: "prefix" = every page that year starts the
   * same ("Saison 2005-2006 du …", French); "suffix" = the club's own page
   * title then the season ("Genoa Cricket and Football Club 2008-2009", Italian);
   * "search" = no fixed pattern: any title with the season and the club's name
   * ("Temporada 2005-2006 del RCD Espanyol", "Plantilla 2008-2009 Club Atlético Osasuna", Catalan).
   */
  naming: "prefix" | "suffix" | "search";
  /** "Saison 2005-2006 " (prefix) or " 2005-2006" (suffix). */
  prefix: (season: number) => string;
  rules: SectionRules;
  /** Club words too common to tell two clubs apart. */
  generic: Set<string>;
  /** Other names a club goes by in this language (English title -> names). */
  aliases?: Record<string, string[]>;
  /** A page whose title says it is a squad list: its lead section is the squad. */
  squadTitle?: RegExp;
}

export const LOCAL: Record<string, LocalWiki> = {
  fr: {
    lang: "fr",
    leagues: ["Ligue 1"],
    naming: "prefix",
    prefix: (s) => `Saison ${s}-${s + 1} `,
    rules: FR_RULES,
    generic: new Set([
      "saison",
      "des",
      "club",
      "football",
      "foot",
      "olympique",
      "stade",
      "racing",
      "sporting",
      "athletic",
      "association",
      "sportive",
      "union",
      "olympic",
      "losc",
      "saint",
      "paris",
      "athletique",
      "metropole",
      "atlantique",
      "alsace",
      "lorraine",
      "ardennes",
    ]),
  },
  it: {
    lang: "it",
    leagues: ["Serie A", "Bundesliga", "La Liga", "Ligue 1"],
    naming: "suffix",
    prefix: (s) => ` ${s}-${s + 1}`,
    rules: IT_RULES,
    generic: new Set([
      "associazione",
      "societa",
      "sportiva",
      "unione",
      "calcio",
      "football",
      "club",
      "sport",
      "spa",
      "srl",
      "cricket",
      "and",
      "foot",
      "ball",
      "us",
      "fbc",
      "real",
      "saint",
      "borussia",
      "sport",
      "sportverein",
      "verein",
    ]),
  },
  ca: {
    lang: "ca",
    leagues: ["La Liga"],
    naming: "search",
    prefix: (s) => `${s}-${s + 1}`,
    rules: CA_RULES,
    generic: new Set([
      "temporada",
      "plantilla",
      "del",
      "de",
      "la",
      "club",
      "futbol",
      "real",
      "reial",
      "rcd",
      "cd",
      "ca",
      "ud",
      "cf",
      "atletico",
      "deportivo",
      "deportiu",
    ]),
    aliases: { "Gimnàstic de Tarragona": ["Nàstic"] },
    squadTitle: /plantilla/i,
  },
};

/** Not the men's football team: women's, reserve, or another sport. */
const OTHER_TEAM =
  /f[ée]minin|women|r[ée]serve|\bB\b|\bII\b|rugby|basket|baloncesto|pallacanestro|pallavolo|\brari\b|nuoto|handball|hand-ball|hockey|volley|futsal/i;

/**
 * The local season page for a club, from that season's page titles: it must
 * share a word that names the club (not a common one); most shared words
 * wins, and a tie means no answer.
 */
export function matchPage(
  wikiClub: string,
  titles: string[],
  prefix: string,
  generic: Set<string>,
): string | null {
  const words = (x: string) => clubWords(x).filter((w) => !generic.has(w));
  const mine = new Set(words(wikiClub.replace(/ \(.*\)$/, "")));
  let best: string | null = null;
  let bestN = 0;
  let tie = false;
  for (const t of titles) {
    if (!t.startsWith(prefix) || OTHER_TEAM.test(t)) continue;
    const n = new Set(words(t.slice(prefix.length)).filter((w) => mine.has(w))).size;
    if (n > bestN) [best, bestN, tie] = [t, n, false];
    else if (n && n === bestN) tie = true;
  }
  return tie ? null : best;
}

/** Every page title starting with the prefix (no redirects), saved as it goes. */
async function titlesStarting(prefix: string, host: string): Promise<string[]> {
  const name = `allpages-${host}-${prefix.trim()}.json`;
  const done = cached<string[]>(name);
  if (done) return done;
  const out: string[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const r = await wiki(
      {
        action: "query",
        list: "allpages",
        apprefix: prefix,
        aplimit: "500",
        apfilterredir: "nonredirects",
        ...cont,
      },
      host,
    );
    out.push(...(r.query?.allpages ?? []).map((p: { title: string }) => p.title));
    if (!r.continue) break;
    cont = r.continue;
  }
  save(name, out);
  return out;
}

/** Page texts in one language, saved as they come ("" = no such page). */
async function pagesSaved(titles: string[], lang: string): Promise<Record<string, string>> {
  const name = `pages-${lang}.json`;
  const text = cached<Record<string, string>>(name) ?? {};
  const missing = titles.filter((t) => !(t in text));
  for (let i = 0; i < missing.length; i += 20) {
    const got = await pages(missing.slice(i, i + 20), `${lang}.wikipedia.org`);
    for (const t of missing.slice(i, i + 20)) text[t] = got.get(t) ?? "";
    save(name, text);
  }
  return text;
}

/** Each English club title's page title in another language (via Wikidata), saved. */
async function localTitles(en: string[], lang: string): Promise<Map<string, string>> {
  const name = `clubs-${lang}.json`;
  const done = cached<Record<string, string | null>>(name) ?? {};
  const todo = en.filter((t) => !(t in done));
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    const r = await wd({
      action: "wbgetentities",
      sites: "enwiki",
      titles: part.join("|"),
      props: "sitelinks",
      sitefilter: `enwiki|${lang}wiki`,
    });
    for (const t of part) done[t] = null;
    for (const e of Object.values<{ sitelinks?: Record<string, { title: string }> }>(
      r.entities ?? {},
    )) {
      const enT = e.sitelinks?.enwiki?.title;
      if (enT && enT in done) done[enT] = e.sitelinks?.[`${lang}wiki`]?.title ?? null;
    }
    save(name, done);
  }
  return new Map(Object.entries(done).filter((x): x is [string, string] => !!x[1]));
}

/** Search for "<old club name> 2005-2006" when the club's page name changed since. */
/**
 * Any page whose title has the season ("2005-2006") and a word of the club's
 * name or an alias; the most shared words wins, a tie means no answer.
 * League, cup and women's pages are left out. Saved as it goes.
 */
export function pickSearchTitle(
  wikiClub: string,
  titles: string[],
  season: string,
  cfg: Pick<LocalWiki, "generic" | "aliases">,
): string | null {
  const names = [wikiClub, ...(cfg.aliases?.[wikiClub] ?? [])].join(" ");
  const ok = titles.filter(
    (t) => t.includes(season) && !/divisi|lliga|copa|supercopa|femen|\bB\b/i.test(t),
  );
  const wrapped = ok.map((t) => `|${t.replace(season, " ")}`);
  const best = matchPage(names, wrapped, "|", cfg.generic);
  return best ? ok[wrapped.indexOf(best)]! : null;
}

async function searchAny(g: WikiSquad, cfg: LocalWiki, host: string): Promise<string | null> {
  const name = `search-${cfg.lang}.json`;
  const done = cached<Record<string, string | null>>(name) ?? {};
  const key = `${g.wikiClub}|${g.season}`;
  if (key in done) return done[key]!;
  const season = cfg.prefix(g.season);
  const all = new Set<string>();
  for (const n of [g.wikiClub, ...(cfg.aliases?.[g.wikiClub] ?? [])]) {
    const words = clubWords(n.replace(/ \(.*\)$/, "")).filter((w) => !cfg.generic.has(w));
    if (!words.length) continue;
    const r = await wiki(
      {
        action: "query",
        list: "search",
        srsearch: `intitle:"${season}" ${words.join(" ")}`,
        srlimit: "20",
        srnamespace: "0",
      },
      host,
    );
    for (const h of r.query?.search ?? []) all.add((h as { title: string }).title);
  }
  const found = pickSearchTitle(g.wikiClub, [...all], season, cfg);
  done[key] = found;
  save(name, done);
  return found;
}

async function searchSuffix(g: WikiSquad, cfg: LocalWiki, host: string): Promise<string | null> {
  const name = `search-${cfg.lang}.json`;
  const done = cached<Record<string, string | null>>(name) ?? {};
  const key = `${g.wikiClub}|${g.season}`;
  if (key in done) return done[key]!;
  const suffix = cfg.prefix(g.season);
  const words = clubWords(g.wikiClub.replace(/ \(.*\)$/, "")).filter((w) => !cfg.generic.has(w));
  let found: string | null = null;
  if (words.length) {
    const r = await wiki(
      {
        action: "query",
        list: "search",
        srsearch: `intitle:"${suffix.trim()}" ${words.join(" ")}`,
        srlimit: "10",
        srnamespace: "0",
      },
      host,
    );
    const titles = (r.query?.search ?? [])
      .map((h: { title: string }) => h.title)
      .filter((t: string) => t.endsWith(suffix));
    found = matchPage(
      g.wikiClub,
      titles.map((t: string) => `${suffix}|${t.slice(0, -suffix.length)}`),
      `${suffix}|`,
      cfg.generic,
    );
    if (found) found = `${found.slice(suffix.length + 1)}${suffix}`;
  }
  done[key] = found;
  save(name, done);
  return found;
}

async function main() {
  const { values } = parseArgs({ options: { lang: { type: "string", default: "fr" } } });
  const cfg = LOCAL[values.lang!];
  if (!cfg) throw new Error(`No rules for language "${values.lang}"`);
  const host = `${cfg.lang}.wikipedia.org`;
  const ours = new Set(loadGz<RawPlayer[]>("players.json.gz").map((p) => p.id));
  const en = JSON.parse(
    readFileSync(new URL("wiki-squads.json", RAW_DIR), "utf8"),
  ) as WikiSquadsFile;
  // gaps English can't fill and another language hasn't filled yet
  let before: WikiSquadsFile | null = null;
  try {
    before = JSON.parse(readFileSync(new URL("wiki-squads-local.json", RAW_DIR), "utf8"));
  } catch {
    // first run
  }
  const k = (s: WikiSquad) => `${s.league}|${s.season}|${s.wikiClub}`;
  const filled = new Set(
    (before?.squads ?? []).filter((s) => usable(s) && !s.page?.startsWith(`${cfg.lang}:`)).map(k),
  );
  const gaps = en.squads.filter(
    (s) => cfg.leagues.includes(s.league) && !usable(s) && !filled.has(k(s)),
  );
  console.log(`${gaps.length} club seasons to look for on ${host}`);

  // 1. the local page for each gap
  const pageOf = new Map<WikiSquad, string>();
  if (cfg.naming === "search")
    for (const g of gaps) {
      const t = await searchAny(g, cfg, host);
      if (t) pageOf.set(g, t);
    }
  else if (cfg.naming === "suffix") {
    // the club's title in this language (Wikidata), then "<title> 2008-2009"; else search
    const localClub = await localTitles([...new Set(gaps.map((g) => g.wikiClub))], cfg.lang);
    const guess = new Map<WikiSquad, string>();
    for (const g of gaps) {
      const c = localClub.get(g.wikiClub);
      if (c) guess.set(g, `${c.replace(/ \(.*\)$/, "")}${cfg.prefix(g.season)}`);
    }
    const have = await pagesSaved([...new Set(guess.values())], cfg.lang);
    for (const [g, t] of guess) if (have[t]) pageOf.set(g, t);
    for (const g of gaps.filter((x) => !pageOf.has(x))) {
      const t = await searchSuffix(g, cfg, host);
      if (t) pageOf.set(g, t);
    }
  } else
    for (const s of [...new Set(gaps.map((g) => g.season))]) {
      const prefix = cfg.prefix(s);
      const titles = await titlesStarting(prefix, host);
      for (const g of gaps.filter((x) => x.season === s)) {
        const t = matchPage(g.wikiClub, titles, prefix, cfg.generic);
        if (t) pageOf.set(g, t);
      }
    }
  console.log(`${pageOf.size} local season pages found`);

  // 2. their text (saved), and the linked players in their squad sections
  const text = await pagesSaved([...new Set(pageOf.values())], cfg.lang);
  const titlesOf = new Map<WikiSquad, string[]>();
  for (const [g, t] of pageOf) {
    // a page titled as the squad list ("Plantilla 2008-2009 …") has the squad in its lead
    const body = text[t] && cfg.squadTitle?.test(t) ? `== Plantilla ==\n${text[t]}` : text[t];
    titlesOf.set(g, body ? squadPlayers(body, cfg.rules) : []);
  }
  const ids = await lookupIds([...new Set([...titlesOf.values()].flat())], cfg.lang);

  // 3. results: only club seasons the local page makes usable
  const found: WikiSquad[] = [];
  for (const [g, ts] of titlesOf) {
    const players = [
      ...new Set(ts.map((t) => ids.get(t)).filter((q): q is string => !!q && ours.has(q))),
    ];
    found.push({
      ...g,
      page: `${cfg.lang}:${pageOf.get(g)}`,
      players,
      unmatched: ts.length - players.length,
    });
  }
  const prevUrl = new URL("wiki-squads-local.json", RAW_DIR);
  let prev: WikiSquadsFile | null = null;
  try {
    prev = JSON.parse(readFileSync(prevUrl, "utf8")) as WikiSquadsFile;
  } catch {
    // first run
  }
  const keep = (prev?.squads ?? []).filter((s) => !s.page?.startsWith(`${cfg.lang}:`));
  const local: WikiSquadsFile = {
    meta: {
      built: new Date().toISOString().slice(0, 10),
      rule: `Club seasons English Wikipedia can't give, from other-language Wikipedias (named in the squad list; out-on-loan rows, reserves and youth teams left out).`,
      source:
        "Wikipedia season pages in other languages (CC BY-SA) and Wikidata (CC0); only player ids are kept.",
    },
    squads: [...keep, ...found.filter(usable)],
  };
  writeFileSync(prevUrl, JSON.stringify(local) + "\n");

  const both = combineSquads(en, local);
  const added = found.filter(usable);
  const lines = [
    `# Pre-2010 gaps filled from local-language Wikipedia`,
    "",
    `Built ${local.meta.built}. ${cfg.lang}.wikipedia.org for ${cfg.leagues.join(", ")}: ${gaps.length} club seasons missing in English, ${pageOf.size} have a local season page, ${added.length} have a usable squad list (${MIN_PLAYERS}+ of our players).`,
    "",
    "| Season | Club | Local page | Players |",
    "|---|---|---|---|",
    ...found
      .sort((a, b) => a.season - b.season || a.wikiClub.localeCompare(b.wikiClub))
      .map(
        (s) =>
          `| ${dash(s.season)} | ${s.wikiClub} | ${s.page} | ${s.players.length}${usable(s) ? "" : " (too few)"} |`,
      ),
    "",
  ];
  writeFileSync(`review/pre-2010-local-${cfg.lang}.md`, lines.join("\n"));
  writeFileSync("review/pre-2010-squads.md", reportMarkdown(both));
  console.log(lines.slice(0, 3).join("\n"));
  console.log(reportMarkdown(both).split("\n").slice(0, 14).join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) void main();
