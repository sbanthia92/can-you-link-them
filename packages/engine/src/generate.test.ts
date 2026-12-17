import { describe, expect, it } from "vitest";
import { addDays, generatePuzzles, isCrossEraDay, seededRandom } from "./generate";
import { checkLink, shortestPath } from "./graph";
import { buildSquadPack } from "./squads";
import { loadPack } from "./pack";

/** 3 clubs x 2 seasons; old players 2010-12, new ones 2021-23, bridges in between. */
const ids = Array.from({ length: 24 }, (_, i) => `P${i}`);
const players = ids.map((id, i) => ({ id, name: id, fame: 100 - i }));
const squads = [];
for (let c = 0; c < 6; c++)
  for (let s = 0; s < 3; s++) {
    const season = c < 3 ? 2010 + s : 2021 + s;
    // overlapping groups of 6, so chains exist
    const members = Array.from({ length: 6 }, (_, k) => ids[(c * 4 + s * 2 + k) % 24]!);
    squads.push({ club: `Club${c}`, season, players: members });
  }
// bridge old and new
squads.push({ club: "Bridge", season: 2016, players: ["P2", "P13", "P22"] });
const pack = loadPack(
  buildSquadPack({ built: "x", rule: "r", source: "s", version: 1 }, players, squads),
);

describe("addDays", () => {
  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("seededRandom", () => {
  it("repeats for the same seed and stays in [0, 1)", () => {
    const a = seededRandom("x");
    const b = seededRandom("x");
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seededRandom("y")()).not.toBe(xs[0]);
  });
});

describe("isCrossEraDay", () => {
  it("is the first of every 7 puzzles", () => {
    expect([1, 2, 7, 8, 15].map(isCrossEraDay)).toEqual([true, false, false, true, true]);
  });
});

describe("generatePuzzles", () => {
  const opts = { from: "2027-01-01", firstNumber: 1, days: 14, pool: 24, gapDays: 3 };
  const made = generatePuzzles(pack, opts);

  it("makes one numbered puzzle a day", () => {
    expect(made.map((p) => p.number)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(made[13]!.date).toBe("2027-01-14");
  });
  it("only makes puzzles whose shortest link needs 2 or 3 players", () => {
    for (const p of made) {
      const len = shortestPath(pack, p.start, p.end)!.length;
      expect(len === 4 || len === 5).toBe(true);
      expect(checkLink(pack, p.start, p.end)).toBeNull();
    }
  });
  it("never repeats a pair, nor a player within the gap", () => {
    const pairs = made.map((p) => [p.start, p.end].sort().join("|"));
    expect(new Set(pairs).size).toBe(pairs.length);
    for (let d = 1; d < made.length; d++)
      for (let back = 1; back < 3 && d - back >= 0; back++) {
        const before = [made[d - back]!.start, made[d - back]!.end];
        expect(before).not.toContain(made[d]!.start);
        expect(before).not.toContain(made[d]!.end);
      }
  });
  it("pairs an early and a recent player on cross-era days", () => {
    for (const p of made.filter((x) => isCrossEraDay(x.number))) {
      const s = [p.start, p.end].map((id) => pack.index.get(id)!);
      const early = s.some((i) => pack.lastSeason[i]! <= 2015);
      const recent = s.some((i) => pack.firstSeason[i]! >= 2020);
      expect(early && recent).toBe(true);
    }
  });
  it("is the same for the same seed and data", () => {
    expect(generatePuzzles(pack, opts)).toEqual(made);
  });
  it("respects past puzzles", () => {
    const next = generatePuzzles(
      pack,
      { ...opts, from: "2027-01-15", firstNumber: 15, days: 3 },
      made,
    );
    const last = made[13]!;
    expect([next[0]!.start, next[0]!.end]).not.toContain(last.start);
    expect([next[0]!.start, next[0]!.end]).not.toContain(last.end);
  });
  it("uses only the most famous players", () => {
    const top = generatePuzzles(pack, { ...opts, firstNumber: 2, days: 3, pool: 16, gapDays: 0 });
    for (const p of top) {
      expect(pack.index.get(p.start)!).toBeLessThan(16);
      expect(pack.index.get(p.end)!).toBeLessThan(16);
    }
  });
  it("follows a given ranking instead of the pack order", () => {
    const rank = [...ids].reverse(); // least famous in the pack first
    const top = generatePuzzles(pack, {
      ...opts,
      firstNumber: 2,
      days: 3,
      pool: 16,
      gapDays: 0,
      rank: ["Nobody", ...rank],
    });
    const allowed = new Set(rank.slice(0, 16));
    for (const p of top) {
      expect(allowed.has(p.start)).toBe(true);
      expect(allowed.has(p.end)).toBe(true);
    }
  });
  it("throws when a day can't be filled", () => {
    expect(() => generatePuzzles(pack, { ...opts, pool: 2 })).toThrow(/No puzzle/);
    expect(() => generatePuzzles(pack, { ...opts, firstNumber: 2, pool: 2 })).toThrow(/No puzzle/);
  });
});
