import { checkLink, findAnswer, type Link } from "./graph";
import type { Pack } from "./pack";
import { MIDDLE_PLAYERS, type Puzzle } from "./puzzle";

/** One link of a submitted chain. */
export interface LinkResult {
  from: string;
  to: string;
  /** The shared club and season, or null if the two were not teammates. */
  link: Link | null;
}

export interface Submission {
  /** start, the three middle players, end. */
  chain: string[];
  /** The four links, checked in order. */
  links: LinkResult[];
  ok: boolean;
}

/**
 * The hint: clubs and seasons of the middle player of one valid answer
 * (one that keeps the player's own picks where it can). Names no player.
 */
export interface Hint {
  /** Club and season the middle player shared with the first player. */
  withFirst: Link;
  /** Club and season the middle player shared with the last player. */
  withLast: Link;
}

export type MoveError = "game-over" | "bad-slot" | "unknown-player" | "already-used" | "not-filled";

export interface Game {
  puzzle: Puzzle;
  /** The three middle slots; null = empty. */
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
  const a = findAnswer(pack, game.puzzle.start, game.puzzle.end);
  return a && [game.puzzle.start, ...a, game.puzzle.end];
}

/**
 * Apply one move and return the new game (the old one is not changed).
 * A refused move returns the same game with `error` set.
 * - set: put a player in a slot (0 = next to start). A player can be used once.
 * - clear: empty a slot.
 * - submit: check all four links in order. All good = won. Otherwise the
 *   lifeline gives one more try; without it the game is lost.
 */
export function applyMove(pack: Pack, game: Game, move: Move): Game {
  if (game.status !== "playing") return refuse(game, "game-over");
  if (move.type === "submit") {
    if (game.slots.some((s) => s === null)) return refuse(game, "not-filled");
    const chain = [game.puzzle.start, ...(game.slots as string[]), game.puzzle.end];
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
    if (ok) return { ...next, status: "won" };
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
 * Use the game's one hint. Gives the two clubs and seasons of a middle player
 * in a valid answer, keeping the player's own picks where it can.
 * Asking again returns the same hint.
 */
export function getHint(pack: Pack, game: Game): Game {
  if (game.hint) return { ...game, error: null };
  if (game.status !== "playing") return refuse(game, "game-over");
  const { start, end } = game.puzzle;
  // keep only picks that are teammates with their fixed end
  const [a, b, c] = game.slots;
  const keepA = a && checkLink(pack, start, a) ? a : null;
  const keepC = c && checkLink(pack, c, end) ? c : null;
  const keepB =
    b && ((keepA && checkLink(pack, keepA, b)) || (keepC && checkLink(pack, b, keepC))) ? b : null;
  const answer = findAnswer(pack, start, end, [keepA, keepB, keepC]);
  if (!answer) return game; // a valid puzzle always has an answer
  const [first, middle, last] = answer;
  return {
    ...game,
    error: null,
    hint: { withFirst: checkLink(pack, first, middle)!, withLast: checkLink(pack, middle, last)! },
  };
}

export interface Score {
  result: "playing" | "won" | "lost";
  /** 3 = first try, no hint; -1 for the hint; -1 for the lifeline; 0 if lost. */
  stars: number;
  tries: number;
  hintUsed: boolean;
  lifelineUsed: boolean;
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
  };
}

/**
 * Spoiler-free share text, one row per try (blue = good link, orange = broken;
 * colour-blind safe):
 *   Can You Link Them? #42 ⭐⭐
 *   🟦🟧🟦🟦
 *   🟦🟦🟦🟦
 *   💡
 */
export function shareText(game: Game, url?: string): string {
  const s = score(game);
  const head = `Can You Link Them? #${game.puzzle.number} ${
    s.result === "won" ? "⭐".repeat(s.stars) : s.result === "lost" ? "❌" : ""
  }`.trimEnd();
  const rows = game.submissions.map((sub) => sub.links.map((l) => (l.link ? "🟦" : "🟧")).join(""));
  if (game.gaveUp) rows.push("🏳️");
  const lines = [head, ...rows];
  if (s.hintUsed) lines.push("💡");
  if (url) lines.push(url);
  return lines.join("\n");
}
