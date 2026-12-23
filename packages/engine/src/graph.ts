import type { Pack } from "./pack";
import { MIDDLE_PLAYERS, MIN_MIDDLE_PLAYERS } from "./rules";

export interface Link {
  club: string;
  /** First season shared at that club, as its start year (2015 = 2015-16). */
  season: number;
  /** Every season shared at that club, in order (squad packs only). */
  seasons?: number[];
}

/** Position of b in a's neighbour list, or -1. */
function edgeAt(pack: Pack, a: number, b: number): number {
  let lo = pack.offsets[a]!;
  let hi = pack.offsets[a + 1]! - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = pack.nbrs[mid]!;
    if (v === b) return mid;
    if (v < b) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

/** Are the two teammates? Quicker than checkLink, which also finds the club. */
export function areTeammates(pack: Pack, a: string, b: string): boolean {
  const i = pack.index.get(a);
  const j = pack.index.get(b);
  return i !== undefined && j !== undefined && i !== j && edgeAt(pack, i, j) >= 0;
}

/** The shared club and season if the two players are teammates, else null. */
export function checkLink(pack: Pack, a: string, b: string): Link | null {
  const i = pack.index.get(a);
  const j = pack.index.get(b);
  if (i === undefined || j === undefined || i === j) return null;
  const k = edgeAt(pack, i, j);
  if (k < 0) return null;
  return (
    sharedAtBestClub(pack, i, j) ?? {
      club: pack.clubs[pack.edgeClub[k]!]!,
      season: pack.edgeSeason[k]!,
    }
  );
}

/** The club where the two shared the most seasons (ties: the earliest), with those seasons. */
function sharedAtBestClub(pack: Pack, i: number, j: number): Link | null {
  const { squads, squadsOf } = pack;
  if (!squads || !squadsOf) return null;
  const a = squadsOf[i]!;
  const b = squadsOf[j]!;
  const byClub = new Map<number, number[]>();
  let x = 0;
  let y = 0;
  while (x < a.length && y < b.length) {
    if (a[x]! < b[y]!) x++;
    else if (a[x]! > b[y]!) y++;
    else {
      const sq = squads[a[x]!]!;
      const list = byClub.get(sq.club) ?? [];
      list.push(sq.season);
      byClub.set(sq.club, list);
      x++;
      y++;
    }
  }
  let best: [number, number[]] | null = null;
  for (const entry of byClub) if (!best || entry[1].length > best[1].length) best = entry;
  if (!best) return null;
  const seasons = [...best[1]].sort((p, q) => p - q);
  return { club: pack.clubs[best[0]]!, season: seasons[0]!, seasons };
}

/**
 * The answer shown on a loss, and used for the hint when there are no picks: a shortest chain when it
 * has 2 or 3 players in between, else a 3-player answer. Middle players only.
 */
export function bestAnswer(pack: Pack, start: string, end: string): string[] | null {
  const path = shortestPath(pack, start, end);
  if (!path) return null;
  const middle = path.slice(1, -1);
  if (middle.length >= MIN_MIDDLE_PLAYERS && middle.length <= MIDDLE_PLAYERS) return middle;
  return findAnswer(pack, start, end);
}

/** Teammates of a player, as indexes. */
function neighbours(pack: Pack, i: number): Int32Array {
  return pack.nbrs.subarray(pack.offsets[i]!, pack.offsets[i + 1]!);
}

/**
 * One shortest chain from a to b (ids, both ends included), or null if there is
 * none. Breadth-first; ties go to the more famous player.
 */
export function shortestPath(pack: Pack, a: string, b: string): string[] | null {
  const s = pack.index.get(a);
  const t = pack.index.get(b);
  if (s === undefined || t === undefined) return null;
  if (s === t) return [a];
  const n = pack.players.length;
  const prev = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  prev[s] = s;
  let head = 0;
  let tail = 0;
  queue[tail++] = s;
  while (head < tail) {
    const u = queue[head++]!;
    for (const v of neighbours(pack, u)) {
      if (prev[v] !== -1) continue;
      prev[v] = u;
      if (v === t) {
        const path = [t];
        let x = t;
        while (x !== s) {
          x = prev[x]!;
          path.push(x);
        }
        return path.reverse().map((i) => pack.players[i]!.id);
      }
      queue[tail++] = v;
    }
  }
  return null;
}

/**
 * A full answer: three different players [first, middle, last] who chain
 * start -> first -> middle -> last -> end, or null if none exists.
 * Picks the most famous middle player, then the most famous first and last.
 * `prefer` (optional, one entry per slot, null = no wish) asks for answers that
 * keep those players; wishes that can't be kept are dropped, last slot first.
 */
export function findAnswer(
  pack: Pack,
  start: string,
  end: string,
  prefer: (string | null)[] = [null, null, null],
): [string, string, string] | null {
  const s = pack.index.get(start);
  const t = pack.index.get(end);
  if (s === undefined || t === undefined || s === t) return null;
  const want = [0, 1, 2].map((k) => {
    const id = prefer[k];
    return id == null ? -1 : (pack.index.get(id) ?? -1);
  });
  // try with every wish, then drop wishes from the end
  const tries = [want, [want[0]!, want[1]!, -1], [want[0]!, -1, -1], [-1, -1, -1]];
  const n = pack.players.length;
  const nearS = new Uint8Array(n);
  const nearT = new Uint8Array(n);
  for (const v of neighbours(pack, s)) nearS[v] = 1;
  for (const v of neighbours(pack, t)) nearT[v] = 1;
  for (const [wa, wb, wc] of tries) {
    const ok = (w: number, v: number) => w < 0 || w === v;
    // middle candidates: teammates of some first-slot candidate, by fame
    const middles: number[] = [];
    if (wb! >= 0) middles.push(wb!);
    else {
      const mark = new Uint8Array(n);
      for (const a of neighbours(pack, s)) for (const m of neighbours(pack, a)) mark[m] = 1;
      for (let m = 0; m < n; m++) if (mark[m]) middles.push(m);
    }
    for (const m of middles) {
      if (m === s || m === t) continue;
      let firsts: number[] = [];
      let lasts: number[] = [];
      for (const v of neighbours(pack, m)) {
        if (nearS[v] && v !== t && ok(wa!, v)) firsts.push(v);
        if (nearT[v] && v !== s && ok(wc!, v)) lasts.push(v);
      }
      if (!firsts.length || !lasts.length) continue;
      firsts = firsts.slice(0, 2);
      lasts = lasts.slice(0, 2);
      for (const a of firsts)
        for (const c of lasts)
          if (a !== c) {
            const id = (i: number) => pack.players[i]!.id;
            return [id(a), id(m), id(c)];
          }
    }
  }
  return null;
}
