/**
 * Can You Link Them? game engine. Pure TypeScript, no DOM, no network.
 * Daily puzzle: link the start player to the end player through exactly
 * 3 players in between (4 links). Checked only on submit, link by link,
 * against the teammate links in the pack. 1 hint and 1 lifeline per game.
 */
export const ENGINE_VERSION = "0.1.0";

export { loadPack, getPlayer, normalize, seasonLabel } from "./pack";
export type { Pack, PackFile, Player } from "./pack";
export { search } from "./search";
export { checkLink, shortestPath, findAnswer } from "./graph";
export type { Link } from "./graph";
export { MIDDLE_PLAYERS, dailyPuzzle, isValidPuzzle, localDate } from "./puzzle";
export type { Puzzle } from "./puzzle";
export { newGame, applyMove, undo, giveUp, getHint, score, shareText } from "./game";
export type { Game, Hint, LinkResult, Move, MoveError, Score, Submission } from "./game";
