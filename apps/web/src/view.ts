/** What the chain shows between players, and the hint and share wording. */
import { checkLink, seasonsLabel, type Game, type Hint, type Link, type Pack } from "@cylt/engine";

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
export function shownChain(game: Game): ChainItem[] {
  const { start, end } = game.puzzle;
  if (game.status === "lost" && game.reveal) return game.reveal.map((id) => ({ id, slot: null }));
  const slots = game.slots
    .map((id, slot) => ({ id, slot }))
    .filter((x) => game.status !== "won" || x.id !== null);
  return [{ id: start, slot: null }, ...slots, { id: end, slot: null }];
}

const seasons = (l: Link) => seasonsLabel(l.seasons ?? [l.season]);
const linkText = (l: Link) => `${l.club} · ${seasons(l)}`;

/**
 * The link under each place but the last, to the next filled place (empty
 * slots are skipped, as on submit). After a submit each shows its club and
 * seasons, or "Never teammates"; a link whose players changed goes blank again.
 * After a loss the answer's links are shown.
 */
export function linkViews(pack: Pack, game: Game): LinkView[] {
  const chain = shownChain(game);
  const last = game.submissions[game.submissions.length - 1];
  return chain.slice(0, -1).map((_, k) => {
    // The line sits right above the next place, so it is drawn only when that
    // place is filled, from the last filled place before it.
    const to = chain[k + 1]!.id;
    const from = chain
      .slice(0, k + 1)
      .reverse()
      .find((x) => x.id !== null)?.id;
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

export function hintText(h: Hint, startName: string, endName: string): string {
  return (
    `In a shortest answer, the player after ${startName} played with him at ${h.withFirst.club} ` +
    `(${seasons(h.withFirst)}), and the player before ${endName} played with him at ` +
    `${h.withLast.club} (${seasons(h.withLast)}).`
  );
}

/** "Forward · Norway", or whatever is known. */
export function detailLine(p: { position?: string; nationality?: string }): string {
  return [p.position, p.nationality].filter(Boolean).join(" · ");
}
