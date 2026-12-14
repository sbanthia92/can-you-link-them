/** Loading the game data the website serves, and choosing today's puzzle. */
import {
  dailyPuzzle,
  loadPack,
  localDate,
  type Pack,
  type PackManifest,
  type Puzzle,
  type SquadPackFile,
} from "@cylt/engine";

export interface GameData {
  pack: Pack;
  puzzles: Puzzle[];
  version: number;
}

type FetchJson = (url: string) => Promise<unknown>;

const fetchJson: FetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
};

/** latest.json, then the pack it names, and the puzzles. */
export async function loadData(base = "./data/", get: FetchJson = fetchJson): Promise<GameData> {
  const [manifest, puzzles] = await Promise.all([
    get(`${base}latest.json`) as Promise<PackManifest>,
    get(`${base}puzzles.json`) as Promise<Puzzle[]>,
  ]);
  const file = (await get(`${base}${manifest.file}`)) as SquadPackFile;
  return { pack: loadPack(file), puzzles, version: manifest.version };
}

/**
 * Today's puzzle by the device's date. `?date=YYYY-MM-DD` picks another day.
 * Before launch, puzzle #1 is shown as a preview.
 */
export function pickPuzzle(
  puzzles: Puzzle[],
  now: Date,
  query = "",
): { puzzle: Puzzle; preview: boolean } | null {
  const asked = new URLSearchParams(query).get("date");
  if (asked) {
    const p = puzzles.find((x) => x.date === asked);
    if (p) return { puzzle: p, preview: asked !== localDate(now) };
  }
  const today = dailyPuzzle(puzzles, now);
  if (today) return { puzzle: today, preview: false };
  const first = puzzles[0];
  if (first && localDate(now) < first.date) return { puzzle: first, preview: true };
  return null;
}

/** Time left until the device's next midnight, as h:mm:ss. */
export function untilMidnight(now: Date): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
