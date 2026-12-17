/**
 * Add daily puzzles to apps/web/public/data/puzzles.json.
 * Run: pnpm --filter @cylt/pipeline puzzles [--days 365] [--from YYYY-MM-DD]
 * (--from is only needed for the very first puzzles.)
 * --remake-after YYYY-MM-DD: keep puzzles up to that date, make the rest again
 * (same last date). Start and end players follow pipeline/raw/pageviews.json.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DATA_DIR, extendPuzzles, loadGamePack, loadRank, readPuzzles } from "./puzzles";

const { values } = parseArgs({
  options: {
    days: { type: "string", default: "365" },
    from: { type: "string" },
    "remake-after": { type: "string" },
  },
});
const path = join(DATA_DIR, "puzzles.json");
const pack = loadGamePack();
const all = readPuzzles(path);
const keep = values["remake-after"];
const before = keep ? all.filter((p) => p.date <= keep) : all;
const days = keep ? all.length - before.length : Number(values.days);
const after = extendPuzzles(pack, before, days, values.from, loadRank(undefined, pack));
writeFileSync(path, JSON.stringify(after, null, 1) + "\n");
const last = after[after.length - 1]!;
console.log(
  `Added ${after.length - before.length} puzzles; now up to #${last.number} on ${last.date}.`,
);
