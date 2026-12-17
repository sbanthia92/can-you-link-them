/**
 * Daily puzzles file: apps/web/public/data/puzzles.json, a list of
 * { number, date, start, end }, served with the game pack.
 */
import { existsSync, readFileSync } from "node:fs";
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
  const m = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8")) as PackManifest;
  return loadPack(JSON.parse(readFileSync(join(dir, m.file), "utf8")) as SquadPackFile);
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

/**
 * Player ids, most viewed on English Wikipedia first (issue #139). With a pack,
 * players with pages in fewer than MIN_LANGUAGES languages are left out (that
 * drops people known mostly for recent news, such as a new manager). Empty if no file.
 */
export function loadRank(path = PAGEVIEWS, pack?: Pack): string[] {
  if (!existsSync(path)) return [];
  const views = JSON.parse(readFileSync(path, "utf8")) as Record<string, number>;
  const fame = (id: string) => pack?.players[pack.index.get(id) ?? -1]?.fame ?? 0;
  return Object.entries(views)
    .filter(([id]) => !NEVER_PICK.has(id) && (!pack || fame(id) >= MIN_LANGUAGES))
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
): Puzzle[] {
  const last = existing[existing.length - 1];
  const start = last ? addDays(last.date, 1) : from;
  if (!start) throw new Error("No puzzles yet: give the first date (--from YYYY-MM-DD)");
  const made = generatePuzzles(
    pack,
    {
      from: start,
      firstNumber: last ? last.number + 1 : 1,
      days,
      seed: start,
      ...(rank?.length ? { rank, pool: RANK_POOL } : {}),
    },
    existing,
  );
  return [...existing, ...made];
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
