/**
 * Add daily puzzles to apps/web/public/data/puzzles.json.
 * Run: pnpm --filter @cylt/pipeline puzzles [--days 365] [--from YYYY-MM-DD]
 * (--from is only needed for the very first puzzles.)
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DATA_DIR, extendPuzzles, loadGamePack, readPuzzles } from "./puzzles";

const { values } = parseArgs({
  options: { days: { type: "string", default: "365" }, from: { type: "string" } },
});
const path = join(DATA_DIR, "puzzles.json");
const pack = loadGamePack();
const before = readPuzzles(path);
const after = extendPuzzles(pack, before, Number(values.days), values.from);
writeFileSync(path, JSON.stringify(after, null, 1) + "\n");
const last = after[after.length - 1]!;
console.log(
  `Added ${after.length - before.length} puzzles; now up to #${last.number} on ${last.date}.`,
);
