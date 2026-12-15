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

/**
 * The compact pack the game downloads: who appeared for each club in each
 * season. Two players are teammates if they share a club season. Much smaller
 * than a list of every pair.
 */
export interface SquadPackFile {
  meta: PackFile["meta"] & {
    /** Goes up by 1 each time the data changes. */
    version: number;
  };
  /**
   * Most famous first: [id, name, fame, nationality, position]; the last two
   * may be missing or null. A player's place here is their index.
   */
  players: PlayerRow[];
  clubs: string[];
  /**
   * [club index, season start year, players]. Players are indexes in increasing
   * order, stored as gaps: the first index, then the difference to the one before.
   */
  squads: [number, number, number[]][];
}

/** [id, name, fame, nationality, position] as stored in a squad pack. */
export type PlayerRow = [string, string, number, (string | null)?, (string | null)?];

export interface Player {
  id: string;
  name: string;
  fame: number;
  /** Country the player plays for, e.g. "Norway". Shown in search. */
  nationality?: string;
  /** Goalkeeper, Defender, Midfielder or Forward. Shown in search. */
  position?: string;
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
  /**
   * First and last season each player appeared in (0 if none). Exact for a
   * squad pack; from first shared seasons only for a pair-list pack.
   */
  firstSeason: Int16Array;
  lastSeason: Int16Array;
  /**
   * Squad pack only: the club seasons each player appeared in, so every season
   * two players shared can be listed. squadsOf[i] = squad indexes, season order.
   */
  squads?: { club: number; season: number }[];
  squadsOf?: Int32Array[];
}

/** First and last season per player from neighbour seasons (pair-list packs). */
function seasonSpan(n: number, offsets: Int32Array, edgeSeason: Int16Array) {
  const firstSeason = new Int16Array(n);
  const lastSeason = new Int16Array(n);
  for (let i = 0; i < n; i++)
    for (let k = offsets[i]!; k < offsets[i + 1]!; k++) {
      const s = edgeSeason[k]!;
      if (!firstSeason[i] || s < firstSeason[i]!) firstSeason[i] = s;
      if (s > lastSeason[i]!) lastSeason[i] = s;
    }
  return { firstSeason, lastSeason };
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

/**
 * Several seasons in a few words: "2010-11", "2010-11 to 2013-14" (in a row),
 * "2010-11, 2012-13", or "2010-11 to 2016-17 (5 seasons)" when there are gaps.
 */
export function seasonsLabel(seasons: number[]): string {
  const s = [...new Set(seasons)].sort((a, b) => a - b);
  if (s.length === 0) return "";
  if (s.length === 1) return seasonLabel(s[0]!);
  const first = s[0]!;
  const last = s[s.length - 1]!;
  if (last - first === s.length - 1) return `${seasonLabel(first)} to ${seasonLabel(last)}`;
  if (s.length === 2) return `${seasonLabel(first)}, ${seasonLabel(last)}`;
  return `${seasonLabel(first)} to ${seasonLabel(last)} (${s.length} seasons)`;
}

/** Build a pack from its JSON (either format). Throws on unknown players. */
export function loadPack(file: PackFile | SquadPackFile): Pack {
  return "squads" in file ? loadSquadPack(file) : loadLinkPack(file);
}

function loadSquadPack(file: SquadPackFile): Pack {
  const players = file.players.map(([id, name, fame, nationality, position]) => {
    const p: Player = { id, name, fame };
    if (nationality) p.nationality = nationality;
    if (position) p.position = position;
    return p;
  });
  const n = players.length;
  const index = new Map<string, number>();
  players.forEach((p, i) => {
    if (index.has(p.id)) throw new Error(`Duplicate player ${p.id}`);
    if (i > 0 && p.fame > players[i - 1]!.fame)
      throw new Error("Players must be most famous first");
    index.set(p.id, i);
  });
  // squads in season order, so the first shared season is found first
  const squads = file.squads
    .map(([club, season, gaps]) => {
      if (!file.clubs[club]) throw new Error(`Unknown club ${club}`);
      let x = -1;
      const members = gaps.map((g, k) => (x = k === 0 ? g : x + g));
      for (const m of members) if (m < 0 || m >= n) throw new Error(`Unknown player index ${m}`);
      return { club, season, members };
    })
    .sort((a, b) => a.season - b.season);
  const mine: number[][] = players.map(() => []);
  const firstSeason = new Int16Array(n);
  const lastSeason = new Int16Array(n);
  squads.forEach((sq, k) => {
    for (const m of sq.members) {
      mine[m]!.push(k);
      if (!firstSeason[m]) firstSeason[m] = sq.season; // squads are in season order
      lastSeason[m] = sq.season;
    }
  });

  const offsets = new Int32Array(n + 1);
  const nb: number[] = [];
  const cl: number[] = [];
  const se: number[] = [];
  const stamp = new Int32Array(n).fill(-1);
  const club = new Int32Array(n);
  const season = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const found: number[] = [];
    for (const k of mine[i]!) {
      const sq = squads[k]!;
      for (const j of sq.members) {
        if (j === i || stamp[j] === i) continue;
        stamp[j] = i;
        club[j] = sq.club;
        season[j] = sq.season;
        found.push(j);
      }
    }
    found.sort((a, b) => a - b);
    for (const j of found) {
      nb.push(j);
      cl.push(club[j]!);
      se.push(season[j]!);
    }
    offsets[i + 1] = nb.length;
  }
  return {
    meta: file.meta,
    players,
    index,
    keys: players.map((p) => normalize(p.name)),
    offsets,
    nbrs: Int32Array.from(nb),
    edgeClub: Int32Array.from(cl),
    edgeSeason: Int16Array.from(se),
    clubs: file.clubs,
    firstSeason,
    lastSeason,
    squads: squads.map(({ club, season }) => ({ club, season })),
    squadsOf: mine.map((m) => Int32Array.from(m)),
  };
}

function loadLinkPack(file: PackFile): Pack {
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
    ...seasonSpan(n, offsets, edgeSeason),
  };
}

/** A player by id, or null. */
export function getPlayer(pack: Pack, id: string): Player | null {
  const i = pack.index.get(id);
  return i === undefined ? null : pack.players[i]!;
}
