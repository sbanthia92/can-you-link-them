import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSquadPack, packManifest, type Puzzle } from "@cylt/engine";
import { brokenPuzzles, extendPuzzles, loadGamePack, readPuzzles, reviewText } from "./puzzles";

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
