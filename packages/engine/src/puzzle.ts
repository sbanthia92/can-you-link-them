import { findAnswer } from "./graph";
import type { Pack } from "./pack";

/** Players to put between the start and end player. */
export const MIDDLE_PLAYERS = 3;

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

/** True if both players are in the pack, differ, and a 3-player answer exists. */
export function isValidPuzzle(pack: Pack, puzzle: Pick<Puzzle, "start" | "end">): boolean {
  return findAnswer(pack, puzzle.start, puzzle.end) !== null;
}
