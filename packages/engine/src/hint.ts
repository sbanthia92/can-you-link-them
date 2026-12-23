import { areTeammates, bestAnswer, checkLink, type Link } from "./graph";
import type { Pack } from "./pack";
import type { Puzzle } from "./puzzle";

/**
 * The hint: one player who takes the chain further from the picks already made.
 * It says how that player is linked to the one before them, and never names them.
 */
export interface Hint {
  /** The slot the player goes in (0 = next to start). */
  slot: number;
  /** Goalkeeper, Defender, Midfielder or Forward, if known. */
  position?: string;
  /** The player just before them in the chain: the start player or a pick. */
  with: string;
  /** Where the two played together. */
  link: Link;
  /** The picks this hint builds on, each in the slot it belongs in. */
  keep: (string | null)[];
  /** Picks that can't be part of the chain this hint builds. */
  drop: string[];
  /** A slot before the last pick that can stay empty, or null. */
  skip: number | null;
}

/** The ways to use the slots, in the order they are preferred: 2 players, then 3. */
const LAYOUTS = [
  [0, 1],
  [0, 2],
  [1, 2],
  [0, 1, 2],
];

/** Every way to choose k items, keeping their order; earlier items first. */
function choose<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) => choose(items.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}

/** Teammates of a player, most famous first. */
function teammates(pack: Pack, id: string): string[] {
  const i = pack.index.get(id)!;
  return [...pack.nbrs.subarray(pack.offsets[i]!, pack.offsets[i + 1]!)].map(
    (j) => pack.players[j]!.id,
  );
}

/**
 * Fill the gaps of a chain (start and end included) so that every link is
 * good, or null if there is no way. Prefers famous players, first gap first.
 */
function fillGaps(pack: Pack, chain: (string | null)[]): string[] | null {
  for (let k = 1; k < chain.length; k++) {
    const a = chain[k - 1];
    const b = chain[k];
    if (a && b && !areTeammates(pack, a, b)) return null;
  }
  const gap = chain.indexOf(null);
  if (gap < 0) return chain as string[];
  const next = chain[gap + 1];
  for (const id of teammates(pack, chain[gap - 1]!)) {
    if (chain.includes(id) || (next && !areTeammates(pack, id, next))) continue;
    const full = fillGaps(
      pack,
      chain.map((x, k) => (k === gap ? id : x)),
    );
    if (full) return full;
  }
  return null;
}

/**
 * The hint for these picks. In order, it tries to: keep the most picks, move
 * the fewest to another slot, use the fewest players, keep the earliest picks.
 * With no picks, or none that can be kept, it follows the shortest answer.
 * Picks stay in the order they were given. Null if the puzzle has no answer.
 */
export function findHint(pack: Pack, puzzle: Puzzle, slots: (string | null)[]): Hint | null {
  const { start, end } = puzzle;
  const picks = slots.flatMap((id, slot) => (id ? [{ id, slot }] : []));
  const build = (layout: number[], places: Map<number, string>, middle: string[]): Hint => {
    const k = layout.findIndex((slot) => !places.has(slot));
    const player = middle[k]!;
    const before = middle[k - 1] ?? start;
    const kept = new Set(places.values());
    const position = pack.players[pack.index.get(player)!]!.position;
    const last = Math.max(...layout);
    const skip = slots.findIndex((_, slot) => slot < last && !layout.includes(slot));
    return {
      slot: layout[k]!,
      ...(position ? { position } : {}),
      with: before,
      link: checkLink(pack, before, player)!,
      keep: slots.map((_, slot) => places.get(slot) ?? null),
      drop: picks.filter((p) => !kept.has(p.id)).map((p) => p.id),
      skip: skip < 0 ? null : skip,
    };
  };

  for (let n = picks.length; n > 0; n--) {
    const options = choose(picks, n).flatMap((kept) =>
      // A hint needs at least one player left to find.
      LAYOUTS.filter((layout) => layout.length > n).flatMap((layout) =>
        choose(layout, n).map((to) => ({
          layout,
          places: new Map(to.map((slot, k) => [slot, kept[k]!.id])),
          moves: to.filter((slot, k) => slot !== kept[k]!.slot).length,
        })),
      ),
    );
    // Stable: equal options stay in the order above.
    options.sort((a, b) => a.moves - b.moves || a.layout.length - b.layout.length);
    for (const { layout, places } of options) {
      const chain = [start, ...layout.map((slot) => places.get(slot) ?? null), end];
      const full = fillGaps(pack, chain);
      if (full) return build(layout, places, full.slice(1, -1));
    }
  }
  const answer = bestAnswer(pack, start, end);
  if (!answer) return null;
  return build(
    answer.map((_, k) => k),
    new Map(),
    answer,
  );
}
