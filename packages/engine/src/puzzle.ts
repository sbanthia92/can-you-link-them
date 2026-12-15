import { shortestPath } from "./graph";
import type { Pack } from "./pack";
import { MIDDLE_PLAYERS, MIN_MIDDLE_PLAYERS } from "./rules";

export { MIDDLE_PLAYERS, MIN_MIDDLE_PLAYERS };

export interface Puzzle {
  /** Puzzle number: 1 on launch day, then +1 a day. */
  number: number;
  /** Local date it is played, YYYY-MM-DD. */
  date: string;
  start: string;
  end: string;
}

/** The device's local date as YYYY-MM-DD. */
export function localDate(now: Date = new Date()): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Today's puzzle (by the device's local date), or null if none is set for today. */
export function dailyPuzzle(puzzles: Puzzle[], now: Date = new Date()): Puzzle | null {
  const today = localDate(now);
  return puzzles.find((p) => p.date === today) ?? null;
}

/**
 * True if the shortest link between the two needs 2 or 3 players in between:
 * no shortcut with 0 or 1, and an answer within the 3 slots.
 */
export function isValidPuzzle(pack: Pack, puzzle: Pick<Puzzle, "start" | "end">): boolean {
  const path = shortestPath(pack, puzzle.start, puzzle.end);
  if (!path) return false;
  const middle = path.length - 2;
  return middle >= MIN_MIDDLE_PLAYERS && middle <= MIDDLE_PLAYERS;
}
