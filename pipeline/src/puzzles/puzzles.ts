/**
 * Daily puzzles file: apps/web/public/data/puzzles.json, a list of
 * { number, date, start, end }, served with the game pack.
 */
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import {
  addDays,
  bestAnswer,
  checkLink,
  generatePuzzles,
  isValidPuzzle,
  loadPack,
  seasonLabel,
  type Pack,
  type PackManifest,
  type Puzzle,
  type SquadPackFile,
} from "@cylt/engine";

export const DATA_DIR = new URL("../../../apps/web/public/data/", import.meta.url).pathname;

/** The newest published game pack. */
export function loadGamePack(dir = DATA_DIR): Pack {
  return loadPack(loadGamePackFile(dir));
}

/** The newest published game pack file, as JSON. */
export function loadGamePackFile(dir = DATA_DIR): SquadPackFile {
  const m = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8")) as PackManifest;
  return JSON.parse(readFileSync(join(dir, m.file), "utf8")) as SquadPackFile;
}

/** pipeline/raw/pageviews.json: { wikidataId: English Wikipedia views in a year }. */
export const PAGEVIEWS = new URL("../../raw/pageviews.json", import.meta.url).pathname;

/** With page views: start and end come from the 400 most viewed (Hargreaves is about #390). */
export const RANK_POOL = 400;

/** Never a start or end player (Shubham, Dec 17: too little known). */
export const NEVER_PICK = new Set([
  "Q16935084", // Cyle Larin
  "Q197697", // Alex Manninger
  "Q19952334", // Luca Zidane
  "Q311586", // Lionel Scaloni
  "Q38053896", // Ruben Vargas
]);

/** Also needed: a page in at least this many Wikipedia languages (Hargreaves has 55). */
export const MIN_LANGUAGES = 40;

/** Premier League clubs in our data (2010-11 on). */
export const PREMIER_LEAGUE_CLUBS = [
  "Arsenal",
  "Aston Villa",
  "Birmingham",
  "Blackburn",
  "Blackpool",
  "Bolton",
  "Bournemouth",
  "Brentford",
  "Brighton",
  "Burnley",
  "Cardiff",
  "Chelsea",
  "Coventry",
  "Crystal Palace",
  "Everton",
  "Fulham",
  "Huddersfield",
  "Hull City",
  "Ipswich",
  "Leeds",
  "Leicester",
  "Liverpool",
  "Luton",
  "Manchester City",
  "Manchester United",
  "Middlesbrough",
  "Newcastle",
  "Norwich",
  "Nottingham Forest",
  "QPR",
  "Reading",
  "Sheffield Utd",
  "Southampton",
  "Stoke City",
  "Sunderland",
  "Swansea",
  "Tottenham",
  "Watford",
  "West Brom",
  "West Ham",
  "Wigan",
  "Wolves",
];

/**
 * Start and end players must have played for one of these clubs (Shubham, Dec 17):
 * Premier League clubs plus Europe's best-known.
 */
export const KNOWN_CLUBS = new Set([
  ...PREMIER_LEAGUE_CLUBS,
  "Barcelona",
  "Real Madrid",
  "Atletico Madrid",
  "Bayern München",
  "Borussia Dortmund",
  "Inter",
  "AC Milan",
  "Juventus",
  "Napoli",
  "Paris Saint Germain",
]);

/** Ids of players who appeared for at least one of `clubs` (names as in the pack). */
export function playedFor(file: SquadPackFile, clubs: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const [club, , gaps] of file.squads) {
    if (!clubs.has(file.clubs[club]!)) continue;
    let i = 0;
    gaps.forEach((g, k) => {
      i = k === 0 ? g : i + g; // players are stored as gaps between indexes
      out.add(file.players[i]![0]);
    });
  }
  return out;
}

/** Players in both sets. */
export function both(a: Set<string> | undefined, b: Set<string>): Set<string> {
  return a ? new Set([...a].filter((x) => b.has(x))) : b;
}

/** earlyLast that counts every player as "early" (any season). */
export const CROSS_ERA_ANY = 9999;

/** pipeline/raw/stints.json.gz and teams.json.gz: club spells from Wikidata. */
export const STINTS = new URL("../../raw/stints.json.gz", import.meta.url).pathname;
export const TEAMS = new URL("../../raw/teams.json.gz", import.meta.url).pathname;

/**
 * Start and end players must have debuted in 2010-11 or later (Shubham, Dec 17):
 * our data starts in 2010-11, so an older star's earlier teammates would not link.
 */
export const DEBUT_FROM = "2010-07-01";

interface Stint {
  player: string;
  team: string;
  start: string | null;
}
interface Team {
  id: string;
  name: string | null;
  leagues?: string[];
}

const NOT_SENIOR =
  /\b(u-?1[5-9]|u-?2[0-3]|under-|youth|primavera|academy|juvenil|jugend|reserves?|national)\b|\s(ii|b)$/i;

/** A senior league club (not a youth, reserve or national team). */
export function isSeniorTeam(t: Team | undefined): boolean {
  return !!t && !!t.leagues?.length && !NOT_SENIOR.test(t.name ?? "");
}

/** Each player's first senior club spell start (YYYY-MM-DD), from Wikidata. */
export function firstSeniorSpell(stints: Stint[], teams: Team[]): Map<string, string> {
  const byId = new Map(teams.map((t) => [t.id, t]));
  const first = new Map<string, string>();
  for (const s of stints) {
    if (!s.start || !isSeniorTeam(byId.get(s.team))) continue;
    const had = first.get(s.player);
    if (!had || s.start < had) first.set(s.player, s.start);
  }
  return first;
}

/** Ids of players whose first senior spell starts on or after DEBUT_FROM. */
export function loadNewEra(stintsPath = STINTS, teamsPath = TEAMS): Set<string> | undefined {
  if (!existsSync(stintsPath) || !existsSync(teamsPath)) return undefined;
  const read = <T>(f: string) => JSON.parse(gunzipSync(readFileSync(f)).toString("utf8")) as T;
  const first = firstSeniorSpell(read<Stint[]>(stintsPath), read<Team[]>(teamsPath));
  return new Set([...first].filter(([, d]) => d >= DEBUT_FROM).map(([id]) => id));
}

/**
 * Player ids, most viewed on English Wikipedia first (issue #139). With a pack,
 * players with pages in fewer than MIN_LANGUAGES languages are left out (that
 * drops people known mostly for recent news, such as a new manager). With
 * `only`, just those players (e.g. loadNewEra()). Empty if no file.
 */
export function loadRank(path = PAGEVIEWS, pack?: Pack, only?: Set<string>): string[] {
  if (!existsSync(path)) return [];
  const views = JSON.parse(readFileSync(path, "utf8")) as Record<string, number>;
  const fame = (id: string) => pack?.players[pack.index.get(id) ?? -1]?.fame ?? 0;
  return Object.entries(views)
    .filter(([id]) => !NEVER_PICK.has(id) && (!pack || fame(id) >= MIN_LANGUAGES))
    .filter(([id]) => !only || only.has(id))
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([id]) => id);
}

export function readPuzzles(path: string): Puzzle[] {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Puzzle[]) : [];
}

/**
 * Add `days` puzzles after the last one (or from `from` if there are none).
 * Old puzzles are kept as they are.
 */
export function extendPuzzles(
  pack: Pack,
  existing: Puzzle[],
  days: number,
  from?: string,
  rank?: string[],
  accept?: (p: Puzzle) => boolean,
): Puzzle[] {
  const last = existing[existing.length - 1];
  const start = last ? addDays(last.date, 1) : from;
  if (!start) throw new Error("No puzzles yet: give the first date (--from YYYY-MM-DD)");
  const opts = (from: string, firstNumber: number, n: number, seed: string) => ({
    from,
    firstNumber,
    days: n,
    seed,
    // All start and end players now debuted in 2010-11 or later, so none
    // left before 2016: the weekly cross-era day pairs anyone with a recent star.
    ...(rank?.length ? { rank, pool: RANK_POOL, earlyLast: CROSS_ERA_ANY } : {}),
  });
  if (!accept)
    return [
      ...existing,
      ...generatePuzzles(pack, opts(start, last ? last.number + 1 : 1, days, start), existing),
    ];
  // With a rule the generator doesn't know: make one day at a time, trying
  // other seeds until the day's pair passes.
  const all = [...existing];
  for (let d = 0; d < days; d++) {
    const date = addDays(start, d);
    const number = (all[all.length - 1]?.number ?? 0) + 1;
    let made: Puzzle | undefined;
    for (let k = 0; k < 200 && !made; k++) {
      const [p] = generatePuzzles(pack, opts(date, number, 1, k ? `${date}#${k}` : date), all);
      if (p && accept(p)) made = p;
    }
    if (!made) throw new Error(`No puzzle found for ${date} (#${number}) that passes the rule`);
    all.push(made);
  }
  return all;
}

const name = (pack: Pack, id: string) => pack.players[pack.index.get(id)!]?.name ?? id;

/** Puzzles from `today` on whose players or answer no longer work with the pack. */
export function brokenPuzzles(pack: Pack, puzzles: Puzzle[], today: string): Puzzle[] {
  return puzzles.filter(
    (p) =>
      p.date >= today &&
      (!pack.index.has(p.start) || !pack.index.has(p.end) || !isValidPuzzle(pack, p)),
  );
}

/**
 * Swap each upcoming puzzle the data now breaks (see brokenPuzzles) for a new
 * pair on the same date and number, made with the same rules as
 * extendPuzzles. Every other puzzle stays as it is. A new pair's players
 * aren't used within 30 days either side, and the pair is never one used before.
 */
export function replaceBroken(
  pack: Pack,
  puzzles: Puzzle[],
  today: string,
  rank?: string[],
  accept?: (p: Puzzle) => boolean,
): { puzzles: Puzzle[]; replaced: { old: Puzzle; made: Puzzle }[] } {
  const all = [...puzzles];
  const replaced: { old: Puzzle; made: Puzzle }[] = [];
  for (const old of brokenPuzzles(pack, puzzles, today)) {
    const i = all.indexOf(old);
    const others = all.filter((_, j) => j !== i);
    const near = new Set(
      others
        .filter((p) => p.date >= addDays(old.date, -30) && p.date <= addDays(old.date, 30))
        .flatMap((p) => [p.start, p.end]),
    );
    let made: Puzzle | undefined;
    for (let k = 0; k < 200 && !made; k++) {
      const seed = `${old.date}#fix${k}`;
      const [p] = generatePuzzles(
        pack,
        {
          from: old.date,
          firstNumber: old.number,
          days: 1,
          seed,
          ...(rank?.length ? { rank, pool: RANK_POOL, earlyLast: CROSS_ERA_ANY } : {}),
        },
        others,
      );
      if (p && !near.has(p.start) && !near.has(p.end) && (!accept || accept(p))) made = p;
    }
    if (!made) throw new Error(`No new puzzle found for ${old.date} (#${old.number})`);
    all[i] = made;
    replaced.push({ old, made });
  }
  return { puzzles: all, replaced };
}

/** The next `count` puzzles from `today`, each with a shortest answer and its clubs and seasons. */
export function reviewText(pack: Pack, puzzles: Puzzle[], today: string, count = 30): string {
  return puzzles
    .filter((p) => p.date >= today)
    .slice(0, count)
    .map((p) => {
      const head = `#${p.number} ${p.date}: ${name(pack, p.start)} -> ${name(pack, p.end)}`;
      const a = bestAnswer(pack, p.start, p.end);
      if (!a) return `${head}\n   NO ANSWER (fix before this date)`;
      const chain = [p.start, ...a, p.end];
      const steps = chain.slice(1).map((to, k) => {
        const l = checkLink(pack, chain[k]!, to)!;
        return `   ${name(pack, chain[k]!)} + ${name(pack, to)}: ${l.club} ${seasonLabel(l.season)}`;
      });
      return [head, ...steps].join("\n");
    })
    .join("\n\n");
}
