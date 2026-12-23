/** What the chain shows between players, and the hint and share wording. */
import {
  bestAnswer,
  checkLink,
  getPlayer,
  MIN_MIDDLE_PLAYERS,
  score,
  seasonsLabel,
  type Game,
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
 * The hint: describes the first player of one shortest answer by position, club
 * and seasons with the start player, never by name. Empty until the hint is used.
 */
export function hintText(pack: Pack, game: Game): string {
  if (!game.hint) return "";
  const { start, end } = game.puzzle;
  const first = bestAnswer(pack, start, end)?.[0];
  const link = (first && checkLink(pack, start, first)) || game.hint.withFirst;
  const position = positionName(first && getPlayer(pack, first)?.position)?.toLowerCase();
  const startName = getPlayer(pack, start)?.name ?? start;
  const who = position === "attacker" ? "An attacker" : `A ${position ?? "player"}`;
  return `${who} who played with ${startName} at ${link.club}, ${seasons(link)}.`;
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

/** The data says "Forward"; the game says "Attacker". Other positions stay as they are. */
function positionName(position?: string): string | undefined {
  return position === "Forward" ? "Attacker" : position;
}

/** "Attacker · Norway", or whatever is known. */
export function detailLine(p: { position?: string; nationality?: string }): string {
  return [positionName(p.position), p.nationality].filter(Boolean).join(" · ");
}

/** "Cody Gakpo" is CG; one name gives its first two letters. */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const first = words[0] ?? "";
  if (words.length < 2) return first.slice(0, 2).toUpperCase();
  return (first[0]! + words[words.length - 1]![0]!).toUpperCase();
}

/** A place on the pitch, in % of the space from the first token to the last. */
export interface Spot {
  x: number;
  y: number;
  /** The text of the pass into this place goes on its free side: the left, or else the right. */
  textLeft: boolean;
}

/** Start and end in the middle, the players between them zigzag left and right. */
export function pitchSpots(n: number): Spot[] {
  return Array.from({ length: n }, (_, k) => {
    const end = k === 0 || k === n - 1;
    const y = n > 1 ? (k / (n - 1)) * 100 : 0;
    if (!end) return { x: k % 2 ? 30 : 70, y, textLeft: k % 2 === 0 };
    // The last pass comes from the side of the last middle player; its text goes on that side.
    return { x: 50, y, textLeft: n % 2 === 1 };
  });
}
