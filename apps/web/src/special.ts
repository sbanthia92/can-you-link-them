/**
 * A big-game puzzle, played on the day of the match. The clubs and their colours
 * sit next to the puzzle in puzzles.json, so a new one needs no app release.
 * A day without this entry looks like any other.
 */
import type { Puzzle } from "@cylt/engine";

export interface Special {
  /** "FA Cup" */
  competition: string;
  /** The start player's club, at home. */
  start: SpecialSide;
  /** The end player's club, away. */
  end: SpecialSide;
}
export interface SpecialSide {
  club: string;
  /** The club's colour, "#rrggbb", the same in every big game. */
  color: string;
  /** The text on it. */
  text: string;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Too close to tell apart at a glance, such as two reds. */
export function lookAlike(a: string, b: string): boolean {
  const other = rgb(b);
  return Math.hypot(...rgb(a).map((x, i) => x - other[i]!)) < 90;
}

/**
 * The big game this puzzle is for, or null on a normal day. As with real kits,
 * an away club that looks like the home club changes: its two colours swap.
 */
export function specialOf(puzzle: Puzzle): Special | null {
  const special = (puzzle as Puzzle & { special?: Special }).special;
  if (!special) return null;
  const { start, end } = special;
  if (!lookAlike(start.color, end.color)) return special;
  return { ...special, end: { ...end, color: end.text, text: end.color } };
}

/** "Chelsea vs Man United" */
export const matchName = (s: Special) => `${s.start.club} vs ${s.end.club}`;

/** The share text with the match on its own line, under the game's name. */
export function withSpecial(text: string, special: Special | null): string {
  if (!special) return text;
  const [first, ...rest] = text.split("\n");
  return [first, `Big game: ${matchName(special)}`, ...rest].join("\n");
}
