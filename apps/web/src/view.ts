/** What the chain shows between players, and the hint and share wording. */
import { checkLink, seasonLabel, type Game, type Hint, type Pack } from "@cylt/engine";

export interface LinkView {
  state: "none" | "good" | "bad" | "answer";
  text: string;
}

/** The chain as shown: start, the 3 slots (or the answer after a loss), end. */
export function shownChain(game: Game): (string | null)[] {
  if (game.status === "lost" && game.reveal) return game.reveal;
  return [game.puzzle.start, ...game.slots, game.puzzle.end];
}

const linkText = (club: string, season: number) => `${club} · ${seasonLabel(season)}`;

/**
 * The 4 links. After a submit each shows its club and season, or "Never
 * teammates"; a link whose players changed since then goes blank again.
 * After a loss the answer's links are shown.
 */
export function linkViews(pack: Pack, game: Game): LinkView[] {
  const chain = shownChain(game);
  if (game.status === "lost" && game.reveal)
    return chain.slice(1).map((to, k) => {
      const l = checkLink(pack, chain[k]!, to!);
      return { state: "answer", text: l ? linkText(l.club, l.season) : "" };
    });
  const last = game.submissions[game.submissions.length - 1];
  return chain.slice(1).map((to, k) => {
    const from = chain[k];
    const r = last?.links[k];
    if (!r || r.from !== from || r.to !== to) return { state: "none", text: "" };
    return r.link
      ? { state: "good", text: linkText(r.link.club, r.link.season) }
      : { state: "bad", text: "Never teammates" };
  });
}

export function hintText(h: Hint): string {
  return (
    `In one answer, Player 2 played with Player 1 at ${h.withFirst.club} in ` +
    `${seasonLabel(h.withFirst.season)}, and with Player 3 at ${h.withLast.club} in ` +
    `${seasonLabel(h.withLast.season)}.`
  );
}

/** "Forward · Norway", or whatever is known. */
export function detailLine(p: { position?: string; nationality?: string }): string {
  return [p.position, p.nationality].filter(Boolean).join(" · ");
}
