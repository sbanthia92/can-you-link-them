import { checkLink } from "./graph";
import type { Pack } from "./pack";
import { isValidPuzzle, type Puzzle } from "./puzzle";

export interface GenerateOptions {
  /** Date of the first new puzzle, YYYY-MM-DD. */
  from: string;
  /** Number of the first new puzzle. */
  firstNumber: number;
  days: number;
  /** Start and end players come from the this many most famous players. Default 500. */
  pool?: number;
  /**
   * Player ids, best known first. When given, "most famous" follows this list
   * instead of the pack's order (ids not in the pack are skipped).
   */
  rank?: string[];
  /** A player can't be a start or end again within this many days. Default 30. */
  gapDays?: number;
  /** Same seed and data give the same puzzles. */
  seed?: string;
  /** "Early" player: last season at most this (2015 = 2015-16). Default 2015. */
  earlyLast?: number;
  /** "Recent" player: first season at least this. Default 2020. */
  recentFirst?: number;
}

/** YYYY-MM-DD plus some days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

/** A small seeded random number generator (mulberry32), giving 0 <= x < 1. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True on the days that must be early-vs-recent: the first of every 7 puzzles. */
export function isCrossEraDay(number: number): boolean {
  return number % 7 === 1;
}

/**
 * Make daily puzzles. Each one:
 * - uses start and end players from the `pool` most famous;
 * - has a valid answer with 3 different players in between, and the two
 *   players were not teammates themselves;
 * - uses no start or end player from the last `gapDays` days (`past` included);
 * - never repeats a pair from `past` or earlier in the run.
 * The first of every 7 puzzles pairs an early player with a recent one.
 * Throws if a day can't be filled.
 */
export function generatePuzzles(pack: Pack, opts: GenerateOptions, past: Puzzle[] = []): Puzzle[] {
  const gap = opts.gapDays ?? 30;
  const earlyLast = opts.earlyLast ?? 2015;
  const recentFirst = opts.recentFirst ?? 2020;
  const rand = seededRandom(opts.seed ?? opts.from);
  const order = opts.rank
    ? opts.rank.map((id) => pack.index.get(id)).filter((i): i is number => i !== undefined)
    : pack.players.map((_, i) => i);
  const pool = order
    .slice(0, opts.pool ?? 500)
    .filter((i) => pack.offsets[i + 1]! > pack.offsets[i]!);
  const early = pool.filter((i) => pack.lastSeason[i]! <= earlyLast);
  const recent = pool.filter((i) => pack.firstSeason[i]! >= recentFirst);

  const all = [...past];
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const seen = new Set(past.map((p) => pairKey(p.start, p.end)));
  const pick = (list: number[]) => pack.players[list[Math.floor(rand() * list.length)]!]!.id;
  const out: Puzzle[] = [];

  for (let d = 0; d < opts.days; d++) {
    const date = addDays(opts.from, d);
    const number = opts.firstNumber + d;
    const since = addDays(date, -gap);
    const used = new Set(
      all.filter((p) => p.date > since && p.date < date).flatMap((p) => [p.start, p.end]),
    );
    const cross = isCrossEraDay(number);
    if (cross && (!early.length || !recent.length))
      throw new Error(`No puzzle found for ${date} (#${number}): no early or recent players`);
    let made: Puzzle | null = null;
    for (let tries = 0; tries < 5000 && !made; tries++) {
      let start: string;
      let end: string;
      if (cross) {
        [start, end] = rand() < 0.5 ? [pick(early), pick(recent)] : [pick(recent), pick(early)];
      } else {
        start = pick(pool);
        end = pick(pool);
      }
      if (start === end || used.has(start) || used.has(end)) continue;
      if (seen.has(pairKey(start, end)) || checkLink(pack, start, end)) continue;
      if (!isValidPuzzle(pack, { start, end })) continue;
      made = { number, date, start, end };
    }
    if (!made) throw new Error(`No puzzle found for ${date} (#${number})`);
    seen.add(pairKey(made.start, made.end));
    all.push(made);
    out.push(made);
  }
  return out;
}
