/** Keeps each day's game on the device, so a refresh resumes it. */
import type { Game, Puzzle } from "@cylt/engine";

const key = (p: Puzzle) => `cylt:game:${p.number}`;

export function loadGame(store: Pick<Storage, "getItem">, puzzle: Puzzle): Game | null {
  try {
    const raw = store.getItem(key(puzzle));
    if (!raw) return null;
    const g = JSON.parse(raw) as Game;
    // only a game of this exact puzzle
    const p = g.puzzle;
    if (p?.date !== puzzle.date || p.start !== puzzle.start || p.end !== puzzle.end) return null;
    if (!Array.isArray(g.slots) || !Array.isArray(g.submissions)) return null;
    return g;
  } catch {
    return null;
  }
}

export function saveGame(store: Pick<Storage, "setItem">, game: Game): void {
  try {
    store.setItem(key(game.puzzle), JSON.stringify({ ...game, error: null }));
  } catch {
    // storage full or blocked: the game still works, it just won't resume
  }
}
