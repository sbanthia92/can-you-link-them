import { normalize, type Pack, type Player } from "./pack";

/**
 * Find players by name. Every player in the pack can be found (not only valid
 * answers), so search never gives the answer away. Needs 2+ letters.
 * Ranked by match quality (exact, starts with, a word starts with, contains),
 * then by fame. Accents and case are ignored.
 */
export function search(pack: Pack, query: string, limit = 6): Player[] {
  const q = normalize(query);
  if (q.replace(/ /g, "").length < 2) return [];
  const tokens = q.split(" ");
  const hits: [number, number][] = []; // [rank, player index]
  pack.keys.forEach((key, i) => {
    let rank: number;
    if (key === q) rank = 0;
    else if (key.startsWith(q)) rank = 1;
    else {
      const words = key.split(" ");
      if (tokens.every((t) => words.some((w) => w.startsWith(t)))) rank = 2;
      else if (key.includes(q)) rank = 3;
      else return;
    }
    hits.push([rank, i]);
  });
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return hits.slice(0, limit).map(([, i]) => pack.players[i]!);
}
