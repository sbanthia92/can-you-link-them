/** What the chain shows between players, and the hint and share wording. */
import {
  checkLink,
  MIN_MIDDLE_PLAYERS,
  score,
  seasonsLabel,
  type Game,
  type Hint,
  type Link,
  type Pack,
} from "@cylt/engine";

export interface LinkView {
  state: "none" | "good" | "bad" | "answer";
  text: string;
}

/** One place in the chain as shown. `slot` is 0-2 for a middle slot, else null. */
export interface ChainItem {
  id: string | null;
  slot: number | null;
}

/**
 * The chain as shown: start, the 3 slots, end. After a win, only the filled
 * slots; after a loss, the answer.
 */
export function shownChain(game: Game, third = true): ChainItem[] {
  const { start, end } = game.puzzle;
  if (game.status === "lost" && game.reveal) return game.reveal.map((id) => ({ id, slot: null }));
  const slots = game.slots
    .map((id, slot) => ({ id, slot }))
    .filter((x) => game.status !== "won" || x.id !== null)
    // The optional 3rd slot is hidden until the player asks for it.
    .filter((x) => third || x.slot < MIN_MIDDLE_PLAYERS || x.id !== null);
  return [{ id: start, slot: null }, ...slots, { id: end, slot: null }];
}

const seasons = (l: Link) => seasonsLabel(l.seasons ?? [l.season]);
const linkText = (l: Link) => `${l.club} · ${seasons(l)}`;

/**
 * The link under each place but the last, to the next place when both are
 * filled. After a submit each shows its club and
 * seasons, or "Never teammates"; a link whose players changed goes blank again.
 * After a loss the answer's links are shown.
 */
export function linkViews(pack: Pack, game: Game, third = true): LinkView[] {
  const chain = shownChain(game, third);
  const last = game.submissions[game.submissions.length - 1];
  return chain.slice(0, -1).map((item, k) => {
    // A line is drawn only between two places side by side that are both
    // filled; an empty slot in between (an open 3rd slot) blanks it.
    const from = item.id;
    const to = chain[k + 1]!.id;
    if (!from || !to) return { state: "none", text: "" };
    if (game.status === "lost" && game.reveal) {
      const l = checkLink(pack, from, to);
      return { state: "answer", text: l ? linkText(l) : "" };
    }
    const r = last?.links.find((x) => x.from === from && x.to === to);
    if (!r) return { state: "none", text: "" };
    return r.link
      ? { state: "good", text: linkText(r.link) }
      : { state: "bad", text: "Never teammates" };
  });
}

/**
 * The hint, in one box under the scoreboard: the first and last links of one
 * shortest answer. It says plainly that other paths work too.
 */
export function hintText(h: Hint, startName: string, endName: string): string[] {
  return [
    `The player after ${startName} played with him at ${linkText(h.withFirst)}.`,
    `The player before ${endName} played with him at ${linkText(h.withLast)}.`,
  ];
}

/**
 * The scoreboard's stars: how many are still in play (or won), and whether
 * they are won. While playing, the hint and a yellow card each take one.
 */
export function starsShown(game: Game): { count: number; won: boolean } {
  if (game.status === "won") return { count: score(game).stars, won: true };
  if (game.status === "lost") return { count: 0, won: false };
  return { count: 3 - (game.hint ? 1 : 0) - (game.lifelineUsed ? 1 : 0), won: false };
}

/** "Forward · Norway", or whatever is known. */
export function detailLine(p: { position?: string; nationality?: string }): string {
  return [p.position, p.nationality].filter(Boolean).join(" · ");
}
