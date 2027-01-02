/** What the chain shows between players, and the hint and share wording. */
import {
  bestAnswer,
  checkLink,
  getHint,
  getPlayer,
  MIN_MIDDLE_PLAYERS,
  newGame,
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
  /** For a proven link: where, and the first season they shared. The shirts use it. */
  at?: { club: string; season: number };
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
const proven = (state: "good" | "answer", l: Link): LinkView => ({
  state,
  text: `${l.club} · ${seasons(l)}`,
  at: { club: l.club, season: Math.min(...(l.seasons ?? [l.season])) },
});

/**
 * The link under each place but the last, to the next place when both are
 * filled. After a submit each shows its club and
 * seasons, or "Never teammates"; a link whose players changed goes blank again.
 * After a loss the answer's links are shown.
 */
export function linkViews(pack: Pack, game: Game, third = true): LinkView[] {
  if (game.status === "lost" && game.reveal) return answerViews(pack, game.reveal).links;
  const chain = shownChain(game, third);
  const last = game.submissions[game.submissions.length - 1];
  return chain.slice(0, -1).map((item, k) => {
    // A line is drawn only between two places side by side that are both
    // filled; an empty slot in between (an open 3rd slot) blanks it.
    const from = item.id;
    const to = chain[k + 1]!.id;
    if (!from || !to) return { state: "none", text: "" };
    const r = last?.links.find((x) => x.from === from && x.to === to);
    if (!r) return { state: "none", text: "" };
    return r.link ? proven("good", r.link) : { state: "bad", text: "Never teammates" };
  });
}

/**
 * After a win with more players than needed: one answer with the fewest,
 * start and end included. Null when the win was already the shortest.
 */
export function shorterAnswer(pack: Pack, game: Game): string[] | null {
  if (game.status !== "won" || score(game).shortest) return null;
  const { start, end } = game.puzzle;
  const middle = bestAnswer(pack, start, end);
  const used = game.slots.filter((id) => id !== null).length;
  return middle && middle.length < used ? [start, ...middle, end] : null;
}

/** An answer as the pitch draws it, with the club and seasons of each link. */
export function answerViews(
  pack: Pack,
  answer: string[],
): { chain: ChainItem[]; links: LinkView[] } {
  return {
    chain: answer.map((id) => ({ id, slot: null })),
    links: answer.slice(1).map((to, k) => {
      const l = checkLink(pack, answer[k]!, to);
      return l ? proven("answer", l) : { state: "answer", text: "" };
    }),
  };
}

/**
 * The game's hint. One saved before hints followed the picks (engine 0.4) was
 * always the hint for an empty chain, so it is worked out again.
 */
function savedHint(pack: Pack, game: Game): Hint | null {
  if (!game.hint || "link" in game.hint) return game.hint;
  return getHint(pack, newGame(game.puzzle)).hint;
}

export interface HintView {
  title: string;
  /** Describes the player by position, club and seasons, never by name. */
  text: string;
  /** What to do with the picks already made, if anything. */
  notes: string[];
  /** The slot to fill next, or null once it is filled or the picks have changed. */
  next: number | null;
}

/** What the hint says, or null until it is used. */
export function hintView(pack: Pack, game: Game): HintView | null {
  const hint = savedHint(pack, game);
  if (!hint) return null;
  const name = (id: string) => getPlayer(pack, id)?.name ?? id;
  const names = (ids: string[]) => ids.map(name).join(" and ");
  const position = positionName(hint.position)?.toLowerCase();
  const who = position === "attacker" ? "An attacker" : `A ${position ?? "player"}`;

  const notes: string[] = [];
  const kept = hint.keep.filter((id): id is string => id !== null);
  // The hint stays as given; the notes follow the picks as they are now.
  const drop = hint.drop.filter((id) => game.slots.includes(id));
  if (kept.some((id) => !game.slots.includes(id)))
    notes.push("You've changed your picks since this hint.");
  if (drop.length)
    notes.push(
      `Take out ${names(drop)}. You don't need ${drop.length > 1 ? "those picks" : "that pick"}.`,
    );
  hint.keep.forEach((id, slot) => {
    if (id && game.slots.includes(id) && game.slots[slot] !== id)
      notes.push(`Move ${name(id)} to Player ${slot + 1}.`);
  });
  if (hint.skip !== null) notes.push(`You can leave Player ${hint.skip + 1} empty.`);

  const ready = hint.keep.every((id, slot) => !id || game.slots[slot] === id);
  return {
    title: `Player ${hint.slot + 1} could be`,
    text: `${who} who played with ${name(hint.with)} at ${hint.link.club}, ${seasons(hint.link)}.`,
    notes,
    next: ready && game.slots[hint.slot] === null ? hint.slot : null,
  };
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

/** A place on the pitch, in % of the space from the first token to the last. */
export interface Spot {
  x: number;
  y: number;
}

/** Start and end in the middle, the players between them zigzag left and right. */
export function pitchSpots(n: number): Spot[] {
  return Array.from({ length: n }, (_, k) => {
    const end = k === 0 || k === n - 1;
    return { x: end ? 50 : k % 2 ? 30 : 70, y: n > 1 ? (k / (n - 1)) * 100 : 0 };
  });
}

/** Names this long can take two lines under a token. */
export const wraps = (name: string): boolean => name.length > 21;

/**
 * What a player wears: the club of the link into them, of the link out of them, or both
 * when they differ. None while no link of theirs is proven.
 */
export function clubsWorn(links: LinkView[], k: number): { club: string; season: number }[] {
  const both = [links[k - 1]?.at, links[k]?.at].filter((x) => x !== undefined);
  return both[1] && both[0]!.club === both[1].club ? [both[0]!] : both;
}

/** Seasons as shown in a club box: long lists with gaps break into lines at the commas. */
export function seasonLines(seasons: string): string[] {
  const lines: string[] = [];
  for (const part of seasons.split(", ")) {
    const line = lines[lines.length - 1];
    if (line && line.length + part.length <= 28) lines[lines.length - 1] = `${line}, ${part}`;
    else lines.push(part);
  }
  return lines;
}

/**
 * The height in px each pass needs for its name, club box and token, or 0 when
 * no club shows. Two-line names and extra season lines need more.
 */
export function passHeight(links: LinkView[], names: (string | null)[]): number {
  const need = links.map((l, k) => {
    if (!l.text) return 0;
    const lines = seasonLines(l.text.split(" · ")[1] ?? "").length;
    return 129 + (wraps(names[k] ?? "") ? 18 : 0) + 15 * (lines - 1);
  });
  return Math.max(0, ...need);
}

/**
 * Where the club box of a pass goes: on its line, halfway between the name under
 * the first player and the token of the next. A two-line name pushes it down.
 */
export function passSpot(from: Spot, to: Spot, fromName: string): { left: string; top: string } {
  const long = wraps(fromName);
  const x = from.x + (to.x - from.x) * (long ? 0.65 : 0.6);
  return { left: `${x}%`, top: `calc(${(from.y + to.y) / 2}% + ${long ? 24 : 15}px)` };
}
