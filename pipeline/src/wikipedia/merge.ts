/**
 * Adds the pre-2010 Wikipedia squad lists (raw/wiki-squads.json) to the
 * API-Football club seasons, so the weekly teammates run keeps them. Pure parts.
 */
import { existsSync, readFileSync } from "node:fs";
import { RAW_DIR } from "../wikidata/raw";
import type { WikiSquad, WikiSquadsFile } from "./squads";
import { clubLabel, usable } from "./squads";

/** Season keys for Wikipedia club seasons start with this, then "<club>|<season>". */
export const WIKI_KEY = "w:";

/**
 * English Wikipedia's club seasons, with the gaps that the league's own
 * Wikipedia fills (a usable local list replaces an unusable English one).
 */
export function combineSquads(en: WikiSquadsFile, local: WikiSquadsFile | null): WikiSquadsFile {
  if (!local) return en;
  const key = (s: WikiSquad) => `${s.league}|${s.season}|${s.wikiClub}`;
  const fill = new Map(local.squads.filter(usable).map((s) => [key(s), s]));
  return {
    meta: en.meta,
    squads: en.squads.map((s) => (usable(s) ? s : (fill.get(key(s)) ?? s))),
  };
}

function read(name: string): WikiSquadsFile | null {
  const url = new URL(name, RAW_DIR);
  return existsSync(url) ? (JSON.parse(readFileSync(url, "utf8")) as WikiSquadsFile) : null;
}

const ALL_RULE =
  "Before 2010-11: named in the club's squad list on its Wikipedia season page (English, else French, Italian or Catalan), else on FootballSquads (top 5 leagues, 2005-06 to 2009-10). Out-on-loan players, players who left, reserves and youth teams are left out.";

/** English Wikipedia's lists with the other Wikipedias' gaps filled, or null before the first run. */
export function loadWikipediaSquads(): WikiSquadsFile | null {
  const en = read("wiki-squads.json");
  return en ? combineSquads(en, read("wiki-squads-local.json")) : null;
}

/**
 * The saved pre-2010 squad lists, or null before the first run: Wikipedia
 * (English, then other languages), then FootballSquads for what's left.
 */
export function loadWikiSquads(): WikiSquadsFile | null {
  const wiki = loadWikipediaSquads();
  if (!wiki) return null;
  const all = combineSquads(wiki, read("squads-footballsquads.json"));
  return { ...all, meta: { ...all.meta, rule: ALL_RULE } };
}

/**
 * Portugal, the Netherlands, Turkey, Belgium and Scotland, 2005-06 to 2009-10 (Turkey to 2010-11), from FootballSquads,
 * or null when that file isn't there: take it out and those seasons are gone.
 */
export const loadMoreLeagues = (): WikiSquadsFile | null => read("squads-more-leagues.json");

/**
 * A FootballSquads page lists the whole squad, so 20+ rows is a full list even
 * when our player list knows fewer of them. Ankaraspor 2009-10 (expelled after
 * a few games) has 16 and doesn't count.
 */
export const fullPage = (s: WikiSquad): boolean => s.players.length + s.unmatched >= 20;

/**
 * Add each usable Wikipedia club season to the players' season keys
 * ("w:Liverpool|2005"). Club names follow the game's API-Football names when
 * they match. Returns how many club seasons were added.
 */
export function addWikiSeasons(
  seasons: Map<string, Set<string>>,
  file: WikiSquadsFile | null,
  knownClubs: string[],
  counts: (s: WikiSquad) => boolean = usable,
): number {
  if (!file) return 0;
  let added = 0;
  for (const sq of file.squads) {
    if (!counts(sq)) continue;
    const key = `${WIKI_KEY}${clubLabel(sq.wikiClub, knownClubs)}|${sq.season}`;
    for (const id of sq.players) {
      if (!seasons.has(id)) seasons.set(id, new Set());
      seasons.get(id)!.add(key);
    }
    added++;
  }
  return added;
}

/** Club name of a season key: API-Football team id, or a Wikipedia club name. */
export function clubOfKey(team: string, teamName: Map<number, string>): string {
  if (team.startsWith(WIKI_KEY)) return team.slice(WIKI_KEY.length);
  return teamName.get(Number(team)) ?? `Team ${team}`;
}

/** Wikidata nationality as shown in search; "United Kingdom" says too little, so it is left out. */
export function wikiNationality(n: string | null | undefined): string | undefined {
  return n && n !== "United Kingdom" ? n : undefined;
}
