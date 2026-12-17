/** Yellow and red cards: what a wrong submit keeps, and what the card chip says. */
import type { Game, Submission } from "@cylt/engine";

export type CardState = "none" | "booked" | "off";

/** No cards, booked (one wrong submit), or sent off (lost on a second wrong submit). */
export function cardState(game: Game): CardState {
  if (game.status === "lost" && !game.gaveUp) return "off";
  return game.lifelineUsed ? "booked" : "none";
}

/**
 * After a wrong submit, the middle players to clear: those not joined to the
 * start, or to the end, by an unbroken run of proven links. In
 * start→A (ok), A→B (broken), B→end (broken), only B is cleared.
 */
export function brokenPlayers(sub: Submission): string[] {
  const middle = sub.chain.slice(1, -1);
  const ok = sub.links.map((l) => l.link !== null);
  return middle.filter((_, i) => {
    // middle[i] is chain[i + 1]; links[j] joins chain[j] and chain[j + 1]
    const fromStart = ok.slice(0, i + 1).every(Boolean);
    const toEnd = ok.slice(i + 1).every(Boolean);
    return !fromStart && !toEnd;
  });
}
