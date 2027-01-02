import { buildSquadPack, loadPack, type Puzzle } from "@cylt/engine";

/** Start S, end E; answers S-A-M-C-E (and S-A2-M2-C2-E). */
export const file = buildSquadPack(
  { built: "2026-12-14", rule: "r", source: "s", version: 3 },
  [
    { id: "S", name: "Start Striker", fame: 100, nationality: "Norway", position: "Forward" },
    { id: "E", name: "End Forward", fame: 90, nationality: "Uruguay", position: "Forward" },
    { id: "A", name: "Alpha Ace", fame: 80, nationality: "Germany", position: "Midfielder" },
    { id: "M", name: "Mid Man", fame: 70, nationality: "Poland", position: "Forward" },
    { id: "C", name: "Carl Close", fame: 60, nationality: "France", position: "Forward" },
    { id: "A2", name: "Alpha Two", fame: 50 },
    { id: "M2", name: "Mid Two", fame: 40 },
    { id: "C2", name: "Carl Two", fame: 30 },
    { id: "L", name: "Lone Wolf", fame: 20 },
  ],
  [
    { club: "Dortmund", season: 2019, players: ["S", "A"] },
    { club: "Dortmund", season: 2012, players: ["A", "M"] },
    { club: "Barcelona", season: 2022, players: ["M", "C"] },
    { club: "Barcelona", season: 2017, players: ["C", "E"] },
    { club: "Lyon", season: 2015, players: ["S", "A2"] },
    { club: "Lyon", season: 2016, players: ["A2", "M2"] },
    { club: "Roma", season: 2018, players: ["M2", "C2"] },
    { club: "Roma", season: 2020, players: ["C2", "E"] },
  ],
);
export const pack = loadPack(file);
export const puzzle: Puzzle = { number: 1, date: "2027-01-01", start: "S", end: "E" };

/** A canvas that draws nothing and keeps the words written on it: jsdom has none of its own. */
export function recordingCanvas() {
  const words = new Set<string>();
  const known: Record<string, unknown> = {
    measureText: (text: string) => ({ width: text.length * 55 }),
    fillText: (text: string) => void words.add(text),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const context = new Proxy(known, { get: (o, k: string) => (k in o ? o[k] : () => {}) });
  return { context: context as unknown as CanvasRenderingContext2D, words };
}
