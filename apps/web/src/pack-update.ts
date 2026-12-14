/**
 * Background data updates. The website serves data/latest.json (the newest
 * pack's version and file name) and data/pack-<version>.json. The game keeps
 * playing with the pack it has, checks latest.json in the background, and
 * downloads a newer pack to use next time it opens. No app update needed.
 */
import { isNewerPack, type PackManifest, type SquadPackFile } from "@cylt/engine";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "json">>;

/**
 * The newer pack from `base` (e.g. "/data/"), or null when the game's pack
 * (version `current`, null if none) is up to date, or the device is offline,
 * or the download is broken. Never throws.
 */
export async function fetchNewerPack(
  base: string,
  current: number | null,
  fetchFn: FetchLike = fetch,
): Promise<{ manifest: PackManifest; pack: SquadPackFile } | null> {
  try {
    const res = await fetchFn(`${base}latest.json`, { cache: "no-cache" });
    if (!res.ok) return null;
    const manifest = (await res.json()) as PackManifest;
    if (!isNewerPack(manifest, current)) return null;
    const packRes = await fetchFn(`${base}${manifest.file}`);
    if (!packRes.ok) return null;
    const pack = (await packRes.json()) as SquadPackFile;
    // a half-written or mismatched file is ignored; the next check tries again
    if (pack.meta?.version !== manifest.version || pack.players?.length !== manifest.players)
      return null;
    return { manifest, pack };
  } catch {
    return null;
  }
}
