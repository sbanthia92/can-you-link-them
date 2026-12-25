/**
 * Five-a-Side Link game engine. Pure TypeScript, no DOM, no network.
 * Daily puzzle: link the start player to the end player through 2 or 3
 * players in between (3 or 4 links); fewest players earns a 🎯 badge. Checked only on submit, link by link,
 * against the teammate links in the pack. 1 hint and 1 lifeline per game.
 */
export const ENGINE_VERSION = "0.5.0";

export { loadPack, getPlayer, normalize, seasonLabel, seasonsLabel } from "./pack";
export type { Pack, PackFile, Player, PlayerRow, SquadPackFile } from "./pack";
export { buildSquadPack, isNewerPack, packManifest, samePackData } from "./squads";
export type { PackManifest, Squad } from "./squads";
export { search } from "./search";
export { bestAnswer, checkLink, shortestPath, findAnswer } from "./graph";
export type { Link } from "./graph";
export {
  MIDDLE_PLAYERS,
  MIN_MIDDLE_PLAYERS,
  dailyPuzzle,
  isValidPuzzle,
  localDate,
} from "./puzzle";
export type { Puzzle } from "./puzzle";
export { addDays, generatePuzzles, isCrossEraDay, seededRandom } from "./generate";
export type { GenerateOptions } from "./generate";
export { newGame, applyMove, undo, giveUp, getHint, score, shareText } from "./game";
export type { Game, LinkResult, Move, MoveError, Score, Submission } from "./game";
export type { Hint } from "./hint";
