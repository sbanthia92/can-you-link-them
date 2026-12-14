/**
 * Daily puzzles file: apps/web/public/data/puzzles.json, a list of
 * { number, date, start, end }, served with the game pack.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  addDays,
  checkLink,
  findAnswer,
  generatePuzzles,
  loadPack,
  seasonLabel,
  type Pack,
  type PackManifest,
  type Puzzle,
  type SquadPackFile,
} from "@cylt/engine";

export const DATA_DIR = new URL("../../../apps/web/public/data/", import.meta.url).pathname;

/** The newest published game pack. */
export function loadGamePack(dir = DATA_DIR): Pack {
  const m = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8")) as PackManifest;
  return loadPack(JSON.parse(readFileSync(join(dir, m.file), "utf8")) as SquadPackFile);
}

export function readPuzzles(path: string): Puzzle[] {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Puzzle[]) : [];
}

/**
 * Add `days` puzzles after the last one (or from `from` if there are none).
 * Old puzzles are kept as they are.
 */
export function extendPuzzles(
  pack: Pack,
  existing: Puzzle[],
  days: number,
  from?: string,
): Puzzle[] {
  const last = existing[existing.length - 1];
  const start = last ? addDays(last.date, 1) : from;
  if (!start) throw new Error("No puzzles yet: give the first date (--from YYYY-MM-DD)");
  const made = generatePuzzles(
    pack,
    { from: start, firstNumber: last ? last.number + 1 : 1, days, seed: start },
    existing,
  );
  return [...existing, ...made];
}

const name = (pack: Pack, id: string) => pack.players[pack.index.get(id)!]?.name ?? id;

/** Puzzles from `today` on whose players or answer no longer work with the pack. */
export function brokenPuzzles(pack: Pack, puzzles: Puzzle[], today: string): Puzzle[] {
  return puzzles.filter(
    (p) =>
      p.date >= today &&
      (!pack.index.has(p.start) ||
        !pack.index.has(p.end) ||
        checkLink(pack, p.start, p.end) !== null ||
        findAnswer(pack, p.start, p.end) === null),
  );
}

/** The next `count` puzzles from `today`, each with one answer and its clubs and seasons. */
export function reviewText(pack: Pack, puzzles: Puzzle[], today: string, count = 30): string {
  return puzzles
    .filter((p) => p.date >= today)
    .slice(0, count)
    .map((p) => {
      const head = `#${p.number} ${p.date}: ${name(pack, p.start)} -> ${name(pack, p.end)}`;
      const a = findAnswer(pack, p.start, p.end);
      if (!a) return `${head}\n   NO ANSWER (fix before this date)`;
      const chain = [p.start, ...a, p.end];
      const steps = chain.slice(1).map((to, k) => {
        const l = checkLink(pack, chain[k]!, to)!;
        return `   ${name(pack, chain[k]!)} + ${name(pack, to)}: ${l.club} ${seasonLabel(l.season)}`;
      });
      return [head, ...steps].join("\n");
    })
    .join("\n\n");
}
