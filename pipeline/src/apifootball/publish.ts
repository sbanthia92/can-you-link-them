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
  type Squad,
  type SquadPackFile,
} from "@cylt/engine";

export const META = {
  rule: "Teammates = appeared for the same club in the same season (top 5 leagues, 2010-11 on).",
  source:
    "Derived from API-Football season player lists (appearances only; no raw API data stored) and Wikidata (CC0).",
};

/** Club seasons from each player's "teamId|season" keys. */
export function squadsFrom(
  seasons: Map<string, Set<string>>,
  teamName: Map<number, string>,
): Squad[] {
  const at = new Map<string, string[]>();
  for (const [id, keys] of seasons) for (const k of keys) at.set(k, [...(at.get(k) ?? []), id]);
  return [...at].map(([k, players]) => {
    const [team, season] = k.split("|").map(Number);
    return { club: teamName.get(team!) ?? `Team ${team}`, season: season!, players };
  });
}

/** Write the pack if its data changed. Returns the live manifest and whether it changed. */
export function publishPack(
  dir: string,
  built: string,
  players: { id: string; name: string; fame: number }[],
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
