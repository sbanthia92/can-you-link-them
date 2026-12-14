import { newGame, type Game } from "@cylt/engine";
import { describe, expect, it } from "vitest";
import { computeStats, loadResults, recordResult } from "./stats";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}
const game = (number: number, patch: Partial<Game>): Game => ({
  ...newGame({ number, date: "2026-12-14", start: "S", end: "E" }),
  ...patch,
});
const ok = { chain: [], links: [], ok: true };
const bad = { chain: [], links: [], ok: false };

describe("recordResult", () => {
  it("saves stars for a win and 0 for a loss", () => {
    const s = memory();
    recordResult(s, game(1, { status: "won", submissions: [ok] }));
    recordResult(s, game(2, { status: "won", submissions: [bad, ok], lifelineUsed: true }));
    recordResult(s, game(3, { status: "lost", gaveUp: true }));
    expect(loadResults(s)).toEqual({ 1: 3, 2: 2, 3: 0 });
  });
  it("ignores a game still on", () => {
    const s = memory();
    recordResult(s, game(1, {}));
    expect(loadResults(s)).toEqual({});
  });
  it("replaying a puzzle replaces its result", () => {
    const s = memory();
    recordResult(s, game(1, { status: "lost" }));
    recordResult(s, game(1, { status: "won", submissions: [ok] }));
    expect(loadResults(s)).toEqual({ 1: 3 });
  });
  it("survives broken or blocked storage", () => {
    expect(loadResults({ getItem: () => "not json" })).toEqual({});
    expect(loadResults({ getItem: () => "[1]" })).toEqual({});
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(recordResult(blocked, game(1, { status: "won", submissions: [ok] }))).toEqual({ 1: 3 });
  });
});

describe("computeStats", () => {
  it("is all zero with no games", () => {
    expect(computeStats({})).toEqual({
      played: 0,
      won: 0,
      winRate: 0,
      current: 0,
      best: 0,
      dist: { 3: 0, 2: 0, 1: 0, lost: 0 },
    });
  });
  it("counts played, wins, stars and win rate", () => {
    const s = computeStats({ 1: 3, 2: 2, 3: 1, 4: 0 }, 4);
    expect(s.played).toBe(4);
    expect(s.won).toBe(3);
    expect(s.winRate).toBe(75);
    expect(s.dist).toEqual({ 3: 1, 2: 1, 1: 1, lost: 1 });
  });
  it("a loss resets the streak", () => {
    const s = computeStats({ 1: 3, 2: 3, 3: 3, 4: 0, 5: 2 }, 5);
    expect(s.best).toBe(3);
    expect(s.current).toBe(1);
  });
  it("a missed day breaks the streak", () => {
    const s = computeStats({ 1: 3, 2: 3, 4: 3 }, 4);
    expect(s.best).toBe(2);
    expect(s.current).toBe(1);
  });
  it("the current streak holds until today's puzzle is played", () => {
    expect(computeStats({ 1: 3, 2: 3 }, 3).current).toBe(2);
    expect(computeStats({ 1: 3, 2: 3 }, 4).current).toBe(0);
  });
  it("skips junk keys", () => {
    expect(computeStats({ x: 3, 0: 3, 1: 2 } as never).played).toBe(1);
  });
});
