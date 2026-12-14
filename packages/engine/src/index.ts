/**
 * Can You Link Them? game engine. Pure TypeScript, no DOM, no network.
 * Daily puzzle: link the start player to the end player through exactly
 * 3 players in between (4 links). Checked only on submit, link by link,
 * against the teammate links in the pack. 1 hint and 1 lifeline per game.
 */
export const ENGINE_VERSION = "0.3.0";

export { loadPack, getPlayer, normalize, seasonLabel } from "./pack";
export type { Pack, PackFile, Player, PlayerRow, SquadPackFile } from "./pack";
export { buildSquadPack, isNewerPack, packManifest, samePackData } from "./squads";
export type { PackManifest, Squad } from "./squads";
export { search } from "./search";
export { checkLink, shortestPath, findAnswer } from "./graph";
export type { Link } from "./graph";
export { MIDDLE_PLAYERS, dailyPuzzle, isValidPuzzle, localDate } from "./puzzle";
export type { Puzzle } from "./puzzle";
export { addDays, generatePuzzles, isCrossEraDay, seededRandom } from "./generate";
export type { GenerateOptions } from "./generate";
export { newGame, applyMove, undo, giveUp, getHint, score, shareText } from "./game";
export type { Game, Hint, LinkResult, Move, MoveError, Score, Submission } from "./game";
