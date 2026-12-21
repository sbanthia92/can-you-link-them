/**
 * Add daily puzzles to apps/web/public/data/puzzles.json.
 * Run: pnpm --filter @cylt/pipeline puzzles [--days 365] [--from YYYY-MM-DD]
 * (--from is only needed for the very first puzzles.)
 * --remake-after YYYY-MM-DD: keep puzzles up to that date, make the rest again
 * (same last date). --fix-broken: swap only the upcoming puzzles the current
 * data breaks (pnpm puzzles:review lists them) for new pairs on the same dates. Start and end players follow pipeline/raw/pageviews.json,
 * debuted in 2010-11 or later (pipeline/raw/stints.json.gz) and played for a
 * Premier League club or one of Europe's best-known (KNOWN_CLUBS); at least
 * one of the two played in the Premier League.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadPack, localDate } from "@cylt/engine";
import {
  DATA_DIR,
  extendPuzzles,
  KNOWN_CLUBS,
  PREMIER_LEAGUE_CLUBS,
  RANK_POOL,
  both,
  loadGamePackFile,
  loadNewEra,
  playedFor,
  loadRank,
  readPuzzles,
  replaceBroken,
} from "./puzzles";

const { values } = parseArgs({
  options: {
    days: { type: "string", default: "365" },
    from: { type: "string" },
    "remake-after": { type: "string" },
    "fix-broken": { type: "boolean", default: false },
  },
});
const path = join(DATA_DIR, "puzzles.json");
const file = loadGamePackFile();
const pack = loadPack(file);
const all = readPuzzles(path);
const keep = values["remake-after"];
const before = keep ? all.filter((p) => p.date <= keep) : all;
const days = keep ? all.length - before.length : Number(values.days);
// To begin with (Shubham, Dec 17): at least one Premier League player each day.
const fit = both(loadNewEra(), playedFor(file, KNOWN_CLUBS));
const pl = playedFor(file, new Set(PREMIER_LEAGUE_CLUBS));
const rank = loadRank(undefined, pack)
  .slice(0, RANK_POOL)
  .filter((id) => fit.has(id));
const accept = (p: { start: string; end: string }) => pl.has(p.start) || pl.has(p.end);
if (values["fix-broken"]) {
  const { puzzles, replaced } = replaceBroken(pack, all, localDate(), rank, accept);
  writeFileSync(path, JSON.stringify(puzzles, null, 1) + "\n");
  const name = (id: string) => pack.players[pack.index.get(id) ?? -1]?.name ?? id;
  console.log(
    replaced.length
      ? replaced
          .map(
            ({ old, made }) =>
              `#${old.number} ${old.date}: ${name(old.start)} -> ${name(old.end)} replaced by ${name(made.start)} -> ${name(made.end)}`,
          )
          .join("\n")
      : "No broken upcoming puzzles.",
  );
  process.exit(0);
}
const after = extendPuzzles(
  pack,
  before,
  days,
  values.from,
  // The 400 most viewed first, then only post-2010 debutants at the known clubs.
  rank,
  accept,
);
writeFileSync(path, JSON.stringify(after, null, 1) + "\n");
const last = after[after.length - 1]!;
console.log(
  `Added ${after.length - before.length} puzzles; now up to #${last.number} on ${last.date}.`,
);
