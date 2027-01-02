/**
 * Publish the game pack for the website: data/pack-<version>.json plus
 * data/latest.json, which says which file is newest. The game reads latest.json
 * and downloads a newer pack in the background. The version goes up only when
 * the data changes. The newest two packs are kept, so a game that is mid-download
 * still finds its file.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildSquadPack,
  packManifest,
  samePackData,
  type PackManifest,
  type Player,
  type Squad,
  type SquadPackFile,
} from "@cylt/engine";
import { clubOfKey } from "../wikipedia/merge";

export const META = {
  rule: "Teammates = in the same club's squad in the same season (top 5 leagues and the top leagues of Portugal, the Netherlands, Turkey, Belgium and Scotland, 2005-06 on). 2010-11 on: appeared at least once (API-Football). 2005-06 to 2009-10: named in the club's squad list on its Wikipedia season page (English, else French, Italian or Catalan), else on FootballSquads.",
  source:
    "Derived from API-Football season player lists (appearances only; no raw API data stored), Wikipedia season pages (CC BY-SA), Wikidata (CC0) and, for club seasons no Wikipedia has, FootballSquads (Source of Material is http://www.footballsquads.com . Material: © FootballSquads.com, 1999 - , All Rights Reserved; non-commercial use, only player ids kept).",
};

/** Club seasons from each player's "teamId|season" keys. */
export function squadsFrom(
  seasons: Map<string, Set<string>>,
  teamName: Map<number, string>,
): Squad[] {
  const at = new Map<string, string[]>();
  for (const [id, keys] of seasons) for (const k of keys) at.set(k, [...(at.get(k) ?? []), id]);
  return [...at].map(([k, players]) => {
    const [team, season] = k.split("|");
    return { club: clubOfKey(team!, teamName), season: Number(season), players };
  });
}

/** Write the pack if its data changed. Returns the live manifest and whether it changed. */
export function publishPack(
  dir: string,
  built: string,
  players: Player[],
  squads: Squad[],
): { manifest: PackManifest; changed: boolean } {
  mkdirSync(dir, { recursive: true });
  const latestPath = join(dir, "latest.json");
  const prev = existsSync(latestPath)
    ? (JSON.parse(readFileSync(latestPath, "utf8")) as PackManifest)
    : null;
  const prevPack =
    prev && existsSync(join(dir, prev.file))
      ? (JSON.parse(readFileSync(join(dir, prev.file), "utf8")) as SquadPackFile)
      : null;
  const version = (prev?.version ?? 0) + 1;
  const pack = buildSquadPack({ built, ...META, version }, players, squads);
  if (prev && samePackData(prevPack, pack)) return { manifest: prev, changed: false };

  const manifest = packManifest(pack);
  writeFileSync(join(dir, manifest.file), JSON.stringify(pack));
  writeFileSync(latestPath, JSON.stringify(manifest, null, 2) + "\n");
  for (const f of readdirSync(dir)) {
    const m = /^pack-(\d+)\.json$/.exec(f);
    if (m && Number(m[1]) < version - 1) rmSync(join(dir, f));
  }
  return { manifest, changed: true };
}
