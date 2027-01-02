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
import type { ShirtNumbers } from "./numbers";

export interface GameData {
  pack: Pack;
  /** For the shirts on the pitch. Null when they didn't load: the game works without. */
  numbers: ShirtNumbers | null;
  puzzles: Puzzle[];
  version: number;
}

type FetchJson = (url: string) => Promise<unknown>;

const fetchJson: FetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return res.json();
};

/** latest.json, then the pack it names, the puzzles and the shirt numbers. */
export async function loadData(base = "./data/", get: FetchJson = fetchJson): Promise<GameData> {
  const loadingNumbers = (get(`${base}numbers.json`) as Promise<ShirtNumbers>).catch(() => null);
  const [manifest, puzzles] = await Promise.all([
    get(`${base}latest.json`) as Promise<PackManifest>,
    get(`${base}puzzles.json`) as Promise<Puzzle[]>,
  ]);
  const file = (await get(`${base}${manifest.file}`)) as SquadPackFile;
  const numbers = await loadingNumbers;
  return { pack: loadPack(file), numbers, puzzles, version: manifest.version };
}

/**
 * loadData in a background worker where the browser has one, so building the
 * teammate graph doesn't freeze the page. Falls back to the main thread.
 */
export function loadDataInBackground(
  base = new URL("./data/", location.href).href,
): Promise<GameData> {
  if (typeof Worker === "undefined") return loadData(base);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./data.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ data?: GameData; error?: string }>) => {
      worker.terminate();
      if (e.data.data) resolve(e.data.data);
      else reject(new Error(e.data.error ?? "Could not load the game data"));
    };
    worker.onerror = () => {
      worker.terminate();
      loadData(base).then(resolve, reject);
    };
    worker.postMessage(base);
  });
}

/**
 * The app ships with the data it was built with, and asks the website for the
 * newest data and puzzles first, so they update without an app release.
 */
export async function loadGameData(
  app: boolean,
  site: string,
  load: (base?: string) => Promise<GameData> = loadDataInBackground,
  timeoutMs = 5000,
): Promise<GameData> {
  if (!app) return load();
  try {
    return await Promise.race([
      load(`${site}data/`),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
  } catch {
    return load();
  }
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
