/**
 * The data pack: players and their teammate links, built by the pipeline
 * (pipeline/raw/season-links.json.gz). Teammates = appeared for the same club
 * in the same season. Every pair in the pack is a sure link; every other pair
 * is not linked.
 */

/** The pack as stored on disk (JSON). */
export interface PackFile {
  meta: { built: string; rule: string; source: string };
  /** Most famous first: [id, name, fame]. Fame = Wikipedia language count. */
  players: [string, string, number][];
  /** [player id, player id, club, first season shared (start year, 2010 = 2010-11)]. */
  links: [string, string, string, number][];
}

export interface Player {
  id: string;
  name: string;
  fame: number;
}

/** A loaded pack, ready for fast lookups. Treat as read-only. */
export interface Pack {
  meta: PackFile["meta"];
  /** Most famous first. A player's place in this list is its index. */
  players: Player[];
  index: Map<string, number>;
  /** Search key per player: lowercase, accents removed. */
  keys: string[];
  /** Neighbours of player i: nbrs[offsets[i] .. offsets[i + 1]), sorted by index. */
  offsets: Int32Array;
  nbrs: Int32Array;
  /** Club (index into clubs) and season of each neighbour entry. */
  edgeClub: Int32Array;
  edgeSeason: Int16Array;
  clubs: string[];
}

/** Lowercase, accents and special letters removed: "Ødegaard" -> "odegaard". */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[øœ]/g, (c) => (c === "ø" ? "o" : "oe"))
    .replace(/æ/g, "ae")
    .replace(/ł/g, "l")
    .replace(/đ/g, "d")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "2015-16" for season 2015. */
export function seasonLabel(season: number): string {
  return `${season}-${String((season + 1) % 100).padStart(2, "0")}`;
}

/** Build a pack from its JSON. Throws if a link names an unknown player. */
export function loadPack(file: PackFile): Pack {
  const players = file.players
    .map(([id, name, fame]) => ({ id, name, fame }))
    .sort((a, b) => b.fame - a.fame);
  const index = new Map<string, number>();
  players.forEach((p, i) => {
    if (index.has(p.id)) throw new Error(`Duplicate player ${p.id}`);
    index.set(p.id, i);
  });

  const clubs: string[] = [];
  const clubIndex = new Map<string, number>();
  const n = players.length;
  const degree = new Int32Array(n);
  const seen = new Set<string>();
  const edges: [number, number, number, number][] = [];
  for (const [a, b, club, season] of file.links) {
    const i = index.get(a);
    const j = index.get(b);
    if (i === undefined || j === undefined) throw new Error(`Link names unknown player: ${a}|${b}`);
    if (i === j) continue;
    const key = i < j ? `${i}|${j}` : `${j}|${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let c = clubIndex.get(club);
    if (c === undefined) {
      c = clubs.length;
      clubs.push(club);
      clubIndex.set(club, c);
    }
    edges.push([i, j, c, season]);
    degree[i]!++;
    degree[j]!++;
  }

  const offsets = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) offsets[i + 1] = offsets[i]! + degree[i]!;
  const fill = offsets.slice(0, n);
  const m = offsets[n]!;
  const nbrs = new Int32Array(m);
  const edgeClub = new Int32Array(m);
  const edgeSeason = new Int16Array(m);
  const put = (from: number, to: number, c: number, s: number) => {
    const k = fill[from]!++;
    nbrs[k] = to;
    edgeClub[k] = c;
    edgeSeason[k] = s;
  };
  for (const [i, j, c, s] of edges) {
    put(i, j, c, s);
    put(j, i, c, s);
  }
  // sort each neighbour list by index, so a link check is a binary search
  for (let i = 0; i < n; i++) {
    const lo = offsets[i]!;
    const hi = offsets[i + 1]!;
    const order = Array.from({ length: hi - lo }, (_, k) => lo + k).sort(
      (x, y) => nbrs[x]! - nbrs[y]!,
    );
    const nb = order.map((k) => nbrs[k]!);
    const cl = order.map((k) => edgeClub[k]!);
    const se = order.map((k) => edgeSeason[k]!);
    nbrs.set(nb, lo);
    edgeClub.set(cl, lo);
    edgeSeason.set(se, lo);
  }

  return {
    meta: file.meta,
    players,
    index,
    keys: players.map((p) => normalize(p.name)),
    offsets,
    nbrs,
    edgeClub,
    edgeSeason,
    clubs,
  };
}

/** A player by id, or null. */
export function getPlayer(pack: Pack, id: string): Player | null {
  const i = pack.index.get(id);
  return i === undefined ? null : pack.players[i]!;
}
