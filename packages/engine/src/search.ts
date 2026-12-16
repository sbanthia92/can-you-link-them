import { normalize, type Pack, type Player } from "./pack";

/** Edit distance (insert, delete, change, or swap two neighbours), stopping early past `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, prev2[j - 2]! + 1);
      cur.push(v);
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Each player's name words, built once per pack. */
const wordCache = new WeakMap<Pack, string[][]>();
function wordsOf(pack: Pack): string[][] {
  let w = wordCache.get(pack);
  if (!w) {
    w = pack.keys.map((k) => k.split(" "));
    wordCache.set(pack, w);
  }
  return w;
}

/** Typos allowed for a query word: none under 4 letters, 1 up to 6, then 2. */
const allowed = (t: string) => (t.length < 4 ? 0 : t.length <= 6 ? 1 : 2);

/**
 * Find players by name. Every player in the pack can be found (not only valid
 * answers), so search never gives the answer away. Needs 2+ letters.
 * Ranked by match quality, then by fame: exact name; a word starts with each
 * query word; the name contains the query or is a close spelling (such as
 * "lewandoski"). Accents and case are ignored.
 */
export function search(pack: Pack, query: string, limit = 6): Player[] {
  const q = normalize(query);
  if (q.replace(/ /g, "").length < 2) return [];
  const tokens = q.split(" ");
  const hits: [number, number][] = []; // [rank, player index]
  const typo = tokens.some((t) => allowed(t) > 0);
  const near: number[] = [];
  const allWords = wordsOf(pack);
  pack.keys.forEach((key, i) => {
    let rank: number;
    if (key === q) rank = 0;
    else if (key.startsWith(q)) rank = 1;
    else {
      const words = allWords[i]!;
      if (tokens.every((t) => words.some((w) => w.startsWith(t)))) rank = 1;
      else if (key.includes(q)) rank = 2;
      // "vanpersie" finds "robin van persie": compare with the spaces removed
      else if (key.replace(/ /g, "").includes(q.replace(/ /g, ""))) rank = 2;
      else {
        if (typo) near.push(i);
        return;
      }
    }
    hits.push([rank, i]);
  });
  if (hits.length < limit && typo)
    for (const i of near) {
      const words = allWords[i]!;
      const close = tokens.every((t) => {
        const max = allowed(t);
        return words.some(
          (w) =>
            // a typo rarely hits the first letter (a swap of the first two is fine)
            (w[0] === t[0] || (w[1] === t[0] && w[0] === t[1])) &&
            (editDistance(t, w.slice(0, t.length), max) <= max || editDistance(t, w, max) <= max),
        );
      });
      if (close) hits.push([2, i]);
    }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return hits.slice(0, limit).map(([, i]) => pack.players[i]!);
}
