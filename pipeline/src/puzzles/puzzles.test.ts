import { mkdtempSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSquadPack, packManifest, type Puzzle } from "@cylt/engine";
import {
  brokenPuzzles,
  extendPuzzles,
  firstSeniorSpell,
  isSeniorTeam,
  loadGamePack,
  loadNewEra,
  loadRank,
  playedFor,
  both,
  readPuzzles,
  replaceBroken,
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
  it("keeps only the given players", () => {
    const f = join(dir, "pageviews4.json");
    writeFileSync(f, JSON.stringify({ P1: 10, P2: 300, P3: 50 }));
    expect(loadRank(f, undefined, new Set(["P1", "P3"]))).toEqual(["P3", "P1"]);
  });
});

const club = { id: "T1", name: "Fulham F.C.", leagues: ["L1"] };
const youth = { id: "T2", name: "Fulham U21", leagues: ["L2"] };
const nat = { id: "T3", name: "Norway national football team", leagues: ["L3"] };
const noLeague = { id: "T4", name: "Some Club", leagues: [] };

describe("isSeniorTeam", () => {
  it("is true for a league club", () => expect(isSeniorTeam(club)).toBe(true));
  it("is false for youth, national and league-less teams", () => {
    expect(isSeniorTeam(youth)).toBe(false);
    expect(isSeniorTeam(nat)).toBe(false);
    expect(isSeniorTeam(noLeague)).toBe(false);
    expect(isSeniorTeam({ id: "T5", name: "Barcelona B", leagues: ["L"] })).toBe(false);
    expect(isSeniorTeam(undefined)).toBe(false);
  });
});

describe("firstSeniorSpell", () => {
  it("takes the earliest senior club start, skipping youth spells and missing dates", () => {
    const first = firstSeniorSpell(
      [
        { player: "A", team: "T2", start: "2005-01-01" },
        { player: "A", team: "T1", start: "2012-08-01" },
        { player: "A", team: "T1", start: null },
        { player: "B", team: "T1", start: "2004-01-01" },
        { player: "B", team: "T1", start: "2011-01-01" },
        { player: "C", team: "T3", start: "2015-01-01" },
      ],
      [club, youth, nat],
    );
    expect(Object.fromEntries(first)).toEqual({ A: "2012-08-01", B: "2004-01-01" });
  });
});

describe("loadNewEra", () => {
  it("lists players whose first senior spell is 2010-11 or later", () => {
    const st = join(dir, "stints.json.gz");
    const tm = join(dir, "teams.json.gz");
    writeFileSync(
      st,
      gzipSync(
        JSON.stringify([
          { player: "New", team: "T1", start: "2010-07-01" },
          { player: "Old", team: "T1", start: "2010-01-01" },
        ]),
      ),
    );
    writeFileSync(tm, gzipSync(JSON.stringify([club])));
    expect([...loadNewEra(st, tm)!]).toEqual(["New"]);
  });
  it("is undefined when the files are missing", () =>
    expect(loadNewEra(join(dir, "x.gz"), join(dir, "y.gz"))).toBeUndefined());
});

describe("readPuzzles", () => {
  it("is empty when there is no file", () =>
    expect(readPuzzles(join(dir, "none.json"))).toEqual([]));
});

describe("playedFor", () => {
  it("lists everyone who appeared for the given clubs", () => {
    // Club1 holds P2..P5 (players are stored as gaps in the file)
    expect([...playedFor(file, new Set(["Club1"]))].sort()).toEqual(["P2", "P3", "P4", "P5"]);
    expect(playedFor(file, new Set(["Nowhere"])).size).toBe(0);
  });
});

describe("both", () => {
  it("keeps players in both sets, or the second when the first is missing", () => {
    expect([...both(new Set(["A", "B"]), new Set(["B", "C"]))]).toEqual(["B"]);
    expect([...both(undefined, new Set(["C"]))]).toEqual(["C"]);
  });
});

describe("extendPuzzles", () => {
  it("only keeps days that pass the extra rule", () => {
    const plain = extendPuzzles(pack, [], 3, "2027-01-01");
    const want = new Set([plain[0]!.start, plain[1]!.end, plain[2]!.start]);
    const ok = (p: Puzzle) => want.has(p.start) || want.has(p.end);
    const made = extendPuzzles(pack, [], 3, "2027-01-01", undefined, ok);
    expect(made).toHaveLength(3);
    expect(made.every(ok)).toBe(true);
  });
  it("throws when no pair passes the extra rule", () => {
    expect(() => extendPuzzles(pack, [], 1, "2027-01-01", undefined, () => false)).toThrow(
      /passes the rule/,
    );
  });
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

describe("replaceBroken", () => {
  const ok = extendPuzzles(pack, [], 1, "2027-01-01")[0]!;
  const bad: Puzzle = { number: 2, date: "2027-01-02", start: "P0", end: "gone" };
  const teammates: Puzzle = { number: 3, date: "2027-01-03", start: "P0", end: "P1" };
  it("swaps only broken upcoming puzzles, keeping date and number", () => {
    const { puzzles, replaced } = replaceBroken(pack, [ok, bad, teammates], "2027-01-01");
    expect(puzzles[0]).toEqual(ok);
    expect(replaced.map((r) => r.old)).toEqual([bad, teammates]);
    expect(puzzles.slice(1).map((p) => [p.number, p.date])).toEqual([
      [2, "2027-01-02"],
      [3, "2027-01-03"],
    ]);
    expect(brokenPuzzles(pack, puzzles, "2027-01-01")).toEqual([]);
    // no player repeats within 30 days
    const ends = puzzles.flatMap((p) => [p.start, p.end]);
    expect(new Set(ends).size).toBe(ends.length);
  });
  it("leaves past puzzles alone and reports nothing when all work", () => {
    const { puzzles, replaced } = replaceBroken(pack, [ok, bad], "2027-01-03");
    expect(puzzles).toEqual([ok, bad]);
    expect(replaced).toEqual([]);
  });
  it("keeps to the extra rule and throws when nothing passes", () => {
    expect(() => replaceBroken(pack, [ok, bad], "2027-01-01", undefined, () => false)).toThrow(
      /No new puzzle/,
    );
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
