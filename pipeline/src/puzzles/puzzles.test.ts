import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSquadPack, packManifest, type Puzzle } from "@cylt/engine";
import {
  brokenPuzzles,
  extendPuzzles,
  loadGamePack,
  loadRank,
  readPuzzles,
  reviewText,
} from "./puzzles";

// a small pack in a temp folder: two overlapping groups of clubs
const ids = Array.from({ length: 16 }, (_, i) => `P${i}`);
const file = buildSquadPack(
  { built: "x", rule: "r", source: "s", version: 4 },
  ids.map((id, i) => ({ id, name: `Name ${i}`, fame: 100 - i })),
  Array.from({ length: 8 }, (_, c) => ({
    club: `Club${c}`,
    season: c < 4 ? 2011 : 2021,
    players: Array.from({ length: 4 }, (_, k) => ids[(c * 2 + k) % 16]!),
  })),
);
const dir = mkdtempSync(join(tmpdir(), "puzzles-"));
writeFileSync(join(dir, "latest.json"), JSON.stringify(packManifest(file)));
writeFileSync(join(dir, "pack-4.json"), JSON.stringify(file));
const pack = loadGamePack(dir);

describe("loadGamePack", () => {
  it("loads the pack named in latest.json", () => expect(pack.players).toHaveLength(16));
});

describe("loadRank", () => {
  it("lists ids by page views, most first", () => {
    const f = join(dir, "pageviews.json");
    writeFileSync(f, JSON.stringify({ P1: 10, P2: 300, P3: 50 }));
    expect(loadRank(f)).toEqual(["P2", "P3", "P1"]);
  });
  it("leaves out players in too few Wikipedia languages when given the pack", () => {
    const f = join(dir, "pageviews2.json");
    // fame is 100 - i, so P70+ would be under 40 languages; P1..P15 all pass
    writeFileSync(f, JSON.stringify({ P1: 10, Nobody: 999 }));
    expect(loadRank(f, pack)).toEqual(["P1"]);
  });
  it("never lists players on the never-pick list", () => {
    const f = join(dir, "pageviews3.json");
    writeFileSync(f, JSON.stringify({ P1: 10, Q197697: 999 }));
    expect(loadRank(f)).toEqual(["P1"]);
  });
  it("is empty when there is no file", () => expect(loadRank(join(dir, "no.json"))).toEqual([]));
});

describe("readPuzzles", () => {
  it("is empty when there is no file", () =>
    expect(readPuzzles(join(dir, "none.json"))).toEqual([]));
});

describe("extendPuzzles", () => {
  it("needs a first date when there are no puzzles", () => {
    expect(() => extendPuzzles(pack, [], 3)).toThrow(/--from/);
  });
  it("continues after the last puzzle and keeps the old ones", () => {
    const first = extendPuzzles(pack, [], 2, "2027-01-01");
    // first.number is 1, a cross-era day: early (2011) and recent (2021) players exist
    const more = extendPuzzles(pack, first, 2);
    expect(more.slice(0, 2)).toEqual(first);
    expect(more.map((p) => [p.number, p.date])).toEqual([
      [1, "2027-01-01"],
      [2, "2027-01-02"],
      [3, "2027-01-03"],
      [4, "2027-01-04"],
    ]);
  });
  it("picks start and end players from a ranking when given one", () => {
    const rank = [...ids].reverse(); // P15 first
    const made = extendPuzzles(pack, [], 3, "2027-01-02", rank);
    const allowed = new Set(rank);
    for (const p of made) expect(allowed.has(p.start) && allowed.has(p.end)).toBe(true);
    expect(made).not.toEqual(extendPuzzles(pack, [], 3, "2027-01-02"));
  });
});

describe("brokenPuzzles", () => {
  const ok = extendPuzzles(pack, [], 1, "2027-01-01")[0]!;
  const bad: Puzzle = { number: 2, date: "2027-01-02", start: "P0", end: "gone" };
  const teammates: Puzzle = { number: 3, date: "2027-01-03", start: "P0", end: "P1" };
  it("finds upcoming puzzles that no longer work", () => {
    expect(brokenPuzzles(pack, [ok, bad, teammates], "2027-01-01")).toEqual([bad, teammates]);
  });
  it("ignores past puzzles", () => {
    expect(brokenPuzzles(pack, [ok, bad], "2027-01-03")).toEqual([]);
  });
});

describe("reviewText", () => {
  const list = extendPuzzles(pack, [], 3, "2027-01-01");
  it("prints names and each link's club and season", () => {
    const text = reviewText(pack, list, "2027-01-02", 1);
    expect(text.startsWith("#2 2027-01-02: Name")).toBe(true);
    // the head line, then one line per link (3 or 4 links)
    expect([4, 5]).toContain(text.split("\n").length);
    expect(text).toMatch(/Club\d (2011-12|2021-22)/);
  });
  it("flags a puzzle with no answer", () => {
    const bad: Puzzle = { number: 9, date: "2027-02-01", start: "P0", end: "gone" };
    expect(reviewText(pack, [bad], "2027-01-01")).toContain("NO ANSWER");
  });
});
