/**
 * Stats on this device: one entry per finished puzzle, kept in storage.
 * Streaks follow puzzle numbers: a loss, or a missed day, ends a streak.
 */
import { score, type Game } from "@cylt/engine";

const KEY = "fsl:results";

/** Stars for a win (1-3), 0 for a loss or give up. */
export type Results = Record<string, number>;

export interface Stats {
  played: number;
  won: number;
  winRate: number;
  current: number;
  best: number;
  /** How many games ended with 3, 2, 1 stars, or lost. */
  dist: { 3: number; 2: number; 1: number; lost: number };
}

export function loadResults(store: Pick<Storage, "getItem">): Results {
  try {
    const r = JSON.parse(store.getItem(KEY) ?? "{}") as unknown;
    return r && typeof r === "object" && !Array.isArray(r) ? (r as Results) : {};
  } catch {
    return {};
  }
}

/** Saves a finished game's result. Does nothing while the game is still on. */
export function recordResult(store: Pick<Storage, "getItem" | "setItem">, game: Game): Results {
  const results = loadResults(store);
  if (game.status === "playing") return results;
  const s = score(game);
  const next = { ...results, [game.puzzle.number]: s.result === "won" ? s.stars : 0 };
  try {
    store.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full or blocked
  }
  return next;
}

/**
 * `today` is today's puzzle number: the current streak only counts if the last
 * finished puzzle is today's or yesterday's.
 */
export function computeStats(results: Results, today?: number): Stats {
  const nums = Object.keys(results)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b);
  const dist = { 3: 0, 2: 0, 1: 0, lost: 0 };
  let run = 0;
  let best = 0;
  let prev = -1;
  for (const n of nums) {
    const stars = results[n]!;
    if (stars >= 1 && stars <= 3) {
      dist[stars as 1 | 2 | 3]++;
      run = n === prev + 1 ? run + 1 : 1;
      best = Math.max(best, run);
    } else {
      dist.lost++;
      run = 0;
    }
    prev = n;
  }
  const last = nums[nums.length - 1];
  const current = last !== undefined && (today === undefined || last >= today - 1) ? run : 0;
  const played = nums.length;
  const won = played - dist.lost;
  return {
    played,
    won,
    winRate: played ? Math.round((won / played) * 100) : 0,
    current,
    best,
    dist,
  };
}
