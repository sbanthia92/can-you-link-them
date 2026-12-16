import { bestAnswer, checkLink, shortestPath, type Link } from "./graph";
import type { Pack } from "./pack";
import type { Puzzle } from "./puzzle";
import { MIDDLE_PLAYERS, MIN_MIDDLE_PLAYERS } from "./rules";

/** One link of a submitted chain. */
export interface LinkResult {
  from: string;
  to: string;
  /** The shared club and season, or null if the two were not teammates. */
  link: Link | null;
}

export interface Submission {
  /** start, the 2 or 3 middle players (empty slots skipped), end. */
  chain: string[];
  /** The 3 or 4 links, checked in order. */
  links: LinkResult[];
  ok: boolean;
}

/**
 * The hint, from one shortest answer: the club and season of its first link
 * (start + first player) and of its last link (last player + end). Names no player.
 */
export interface Hint {
  /** Club and season the first player shared with the start player. */
  withFirst: Link;
  /** Club and season the last player shared with the end player. */
  withLast: Link;
}

export type MoveError = "game-over" | "bad-slot" | "unknown-player" | "already-used" | "not-filled";

export interface Game {
  puzzle: Puzzle;
  /** The three middle slots; null = empty. 2 filled is enough to submit. */
  slots: (string | null)[];
  submissions: Submission[];
  hint: Hint | null;
  /** The lifeline is a second try after a wrong submit. */
  lifelineUsed: boolean;
  status: "playing" | "won" | "lost";
  gaveUp: boolean;
  /** One valid answer, shown once the game is lost. */
  reveal: string[] | null;
  /** Why the last move was refused, or null. */
  error: MoveError | null;
  /** Slots in the order they were filled, for undo. */
  history: number[];
  /** Fewest players in between that link the two, set on a win. */
  fewest?: number;
}

export type Move =
  | { type: "set"; slot: number; player: string }
  | { type: "clear"; slot: number }
  | { type: "submit" };

export function newGame(puzzle: Puzzle): Game {
  return {
    puzzle,
    slots: Array<string | null>(MIDDLE_PLAYERS).fill(null),
    submissions: [],
    hint: null,
    lifelineUsed: false,
    status: "playing",
    gaveUp: false,
    reveal: null,
    error: null,
    history: [],
  };
}

const refuse = (game: Game, error: MoveError): Game => ({ ...game, error });

function reveal(pack: Pack, game: Game): string[] | null {
  const a = bestAnswer(pack, game.puzzle.start, game.puzzle.end);
  return a && [game.puzzle.start, ...a, game.puzzle.end];
}

/**
 * Apply one move and return the new game (the old one is not changed).
 * A refused move returns the same game with `error` set.
 * - set: put a player in a slot (0 = next to start). A player can be used once.
 * - clear: empty a slot.
 * - submit: needs 2 or 3 players; empty slots are skipped. Checks each link in
 *   order. All good = won. Otherwise the lifeline gives one more try; without
 *   it the game is lost.
 */
export function applyMove(pack: Pack, game: Game, move: Move): Game {
  if (game.status !== "playing") return refuse(game, "game-over");
  if (move.type === "submit") {
    const picked = game.slots.filter((s): s is string => s !== null);
    if (picked.length < MIN_MIDDLE_PLAYERS) return refuse(game, "not-filled");
    const chain = [game.puzzle.start, ...picked, game.puzzle.end];
    const links = chain.slice(1).map((to, k) => {
      const from = chain[k]!;
      return { from, to, link: checkLink(pack, from, to) };
    });
    const ok = links.every((l) => l.link !== null);
    const next: Game = {
      ...game,
      error: null,
      submissions: [...game.submissions, { chain, links, ok }],
    };
    if (ok) {
      const path = shortestPath(pack, game.puzzle.start, game.puzzle.end);
      return { ...next, status: "won", fewest: path ? path.length - 2 : picked.length };
    }
    if (!game.lifelineUsed) return { ...next, lifelineUsed: true };
    return { ...next, status: "lost", reveal: reveal(pack, game) };
  }
  if (!Number.isInteger(move.slot) || move.slot < 0 || move.slot >= MIDDLE_PLAYERS)
    return refuse(game, "bad-slot");
  const slots = [...game.slots];
  const history = game.history.filter((s) => s !== move.slot);
  if (move.type === "clear") {
    slots[move.slot] = null;
    return { ...game, slots, history, error: null };
  }
  if (!pack.index.has(move.player)) return refuse(game, "unknown-player");
  const { start, end } = game.puzzle;
  const usedElsewhere = slots.some((s, k) => k !== move.slot && s === move.player);
  if (move.player === start || move.player === end || usedElsewhere)
    return refuse(game, "already-used");
  slots[move.slot] = move.player;
  return { ...game, slots, history: [...history, move.slot], error: null };
}

/** Empty the slot filled most recently. */
export function undo(game: Game): Game {
  if (game.status !== "playing") return refuse(game, "game-over");
  const last = game.history[game.history.length - 1];
  if (last === undefined) return { ...game, error: null };
  const slots = [...game.slots];
  slots[last] = null;
  return { ...game, slots, history: game.history.slice(0, -1), error: null };
}

/** End the game as lost and show one valid answer. */
export function giveUp(pack: Pack, game: Game): Game {
  if (game.status !== "playing") return refuse(game, "game-over");
  return { ...game, status: "lost", gaveUp: true, reveal: reveal(pack, game), error: null };
}

/**
 * Use the game's one hint: the first and last links (club and season) of one
 * shortest answer. Asking again returns the same hint.
 */
export function getHint(pack: Pack, game: Game): Game {
  if (game.hint) return { ...game, error: null };
  if (game.status !== "playing") return refuse(game, "game-over");
  const { start, end } = game.puzzle;
  const answer = bestAnswer(pack, start, end);
  if (!answer) return game; // a valid puzzle always has an answer
  return {
    ...game,
    error: null,
    hint: {
      withFirst: checkLink(pack, start, answer[0]!)!,
      withLast: checkLink(pack, answer[answer.length - 1]!, end)!,
    },
  };
}

export interface Score {
  result: "playing" | "won" | "lost";
  /** 3 = first try, no hint; -1 for the hint; -1 for the lifeline; 0 if lost. */
  stars: number;
  tries: number;
  hintUsed: boolean;
  lifelineUsed: boolean;
  /** Won with the fewest players possible (the 🎯 badge). */
  shortest: boolean;
}

export function score(game: Game): Score {
  const hintUsed = game.hint !== null;
  const stars =
    game.status === "won" ? 3 - (hintUsed ? 1 : 0) - (game.submissions.length > 1 ? 1 : 0) : 0;
  return {
    result: game.status,
    stars,
    tries: game.submissions.length,
    hintUsed,
    lifelineUsed: game.lifelineUsed,
    shortest: game.status === "won" && won(game) === game.fewest,
  };
}

/** Players used in the winning chain. */
function won(game: Game): number {
  const last = game.submissions[game.submissions.length - 1];
  return last ? last.chain.length - 2 : 0;
}

/**
 * Spoiler-free share text: the date, then the score with what it cost, in
 * football terms (a wrong try is a yellow card, a second one a red):
 *   Five-a-Side Link · Dec 16
 *   ⭐⭐⭐ 🎯        perfect, shortest link
 *   ⭐⭐ · 💡       used the hint
 *   ⭐⭐ · 🟨       used the lifeline
 *   ⭐ · 💡 🟨      used both
 *   🟨🟥           lost
 *   🏳️             gave up
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-15" -> "Dec 15". */
function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}`;
}

export function shareText(game: Game, url?: string): string {
  const s = score(game);
  let line: string;
  if (game.gaveUp) line = "🏳️";
  else if (s.result === "lost") line = "🟨🟥";
  else {
    const cost = [s.hintUsed && "💡", s.tries > 1 && "🟨"].filter(Boolean).join(" ");
    line = "⭐".repeat(s.stars) + (s.shortest ? " 🎯" : "") + (cost ? ` · ${cost}` : "");
  }
  const lines = [`Five-a-Side Link · ${shortDate(game.puzzle.date)}`, line];
  if (url) lines.push(url);
  return lines.join("\n");
}
