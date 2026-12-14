/**
 * Print the next 30 puzzles with one answer each, for a check by hand, and
 * any upcoming puzzle the current data breaks.
 * Run: pnpm --filter @cylt/pipeline puzzles:review [--from YYYY-MM-DD] [--count 30]
 */
import { join } from "node:path";
import { parseArgs } from "node:util";
import { localDate } from "@cylt/engine";
import { DATA_DIR, brokenPuzzles, loadGamePack, readPuzzles, reviewText } from "./puzzles";

const { values } = parseArgs({
  options: { from: { type: "string" }, count: { type: "string", default: "30" } },
});
const today = values.from ?? localDate();
const pack = loadGamePack();
const puzzles = readPuzzles(join(DATA_DIR, "puzzles.json"));
console.log(reviewText(pack, puzzles, today, Number(values.count)));
const broken = brokenPuzzles(pack, puzzles, today);
console.log(
  broken.length
    ? `\n${broken.length} upcoming puzzles no longer work: ${broken.map((p) => `#${p.number}`).join(", ")}`
    : "\nAll upcoming puzzles work with the current data.",
);
process.exitCode = broken.length ? 1 : 0;
