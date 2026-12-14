import type { Player, PlayerRow, SquadPackFile } from "./pack";

export interface Squad {
  club: string;
  /** Season start year (2015 = 2015-16). */
  season: number;
  /** Ids of the players who appeared. */
  players: string[];
}

/**
 * Make the compact pack (the file the game downloads) from club seasons.
 * Players are put most famous first; squad members that are not in `players`
 * are left out, and squads with fewer than 2 players are dropped (no links).
 */
export function buildSquadPack(
  meta: SquadPackFile["meta"],
  players: Player[],
  squads: Squad[],
): SquadPackFile {
  const sorted = [...players].sort((a, b) => b.fame - a.fame || (a.id < b.id ? -1 : 1));
  const index = new Map(sorted.map((p, i) => [p.id, i]));
  const clubs = [...new Set(squads.map((s) => s.club))].sort();
  const clubIndex = new Map(clubs.map((c, i) => [c, i]));
  const out: SquadPackFile["squads"] = [];
  for (const s of [...squads].sort((a, b) =>
    a.club < b.club ? -1 : a.club > b.club ? 1 : a.season - b.season,
  )) {
    const members = [
      ...new Set(s.players.map((id) => index.get(id)).filter((i) => i !== undefined)),
    ].sort((a, b) => a - b);
    if (members.length < 2) continue;
    out.push([
      clubIndex.get(s.club)!,
      s.season,
      members.map((m, k) => (k ? m - members[k - 1]! : m)),
    ]);
  }
  const used = new Set(out.map(([c]) => c));
  // drop clubs left with no squad, and renumber
  const keep = clubs.map((_, i) => i).filter((i) => used.has(i));
  const renum = new Map(keep.map((old, i) => [old, i]));
  return {
    meta,
    players: sorted.map((p): PlayerRow => {
      if (p.position) return [p.id, p.name, p.fame, p.nationality ?? null, p.position];
      if (p.nationality) return [p.id, p.name, p.fame, p.nationality];
      return [p.id, p.name, p.fame];
    }),
    clubs: keep.map((i) => clubs[i]!),
    squads: out.map(([c, s, m]) => [renum.get(c)!, s, m]),
  };
}

/** What the website serves as data/latest.json: the newest pack file. */
export interface PackManifest {
  version: number;
  /** File name next to latest.json, e.g. "pack-12.json". */
  file: string;
  built: string;
  players: number;
  squads: number;
}

/** The manifest for a pack. */
export function packManifest(pack: SquadPackFile): PackManifest {
  return {
    version: pack.meta.version,
    file: `pack-${pack.meta.version}.json`,
    built: pack.meta.built,
    players: pack.players.length,
    squads: pack.squads.length,
  };
}

/** True if the game should download `latest` (it has no pack, or an older one). */
export function isNewerPack(latest: PackManifest, current: number | null): boolean {
  return current === null || latest.version > current;
}

/** True if two packs hold the same players and squads (build date and version ignored). */
export function samePackData(a: SquadPackFile | null, b: SquadPackFile): boolean {
  if (!a) return false;
  return (
    JSON.stringify([a.players, a.clubs, a.squads]) ===
    JSON.stringify([b.players, b.clubs, b.squads])
  );
}
