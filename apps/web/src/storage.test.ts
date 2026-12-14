import { describe, expect, it } from "vitest";
import { applyMove, newGame } from "@cylt/engine";
import { pack, puzzle } from "./fixture.test-util";
import { loadGame, saveGame } from "./storage";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

describe("saveGame and loadGame", () => {
  it("resumes a saved game", () => {
    const s = memory();
    const g = applyMove(pack, newGame(puzzle), { type: "set", slot: 0, player: "A" });
    saveGame(s, g);
    expect(loadGame(s, puzzle)?.slots).toEqual(["A", null, null]);
  });
  it("ignores another puzzle's game and broken data", () => {
    const s = memory();
    saveGame(s, newGame(puzzle));
    expect(loadGame(s, { ...puzzle, end: "C" })).toBeNull();
    s.m.set("cylt:game:1", "{not json");
    expect(loadGame(s, puzzle)).toBeNull();
    expect(loadGame(s, { ...puzzle, number: 9 })).toBeNull();
  });
  it("keeps working when storage fails", () => {
    expect(() =>
      saveGame(
        {
          setItem: () => {
            throw new Error("full");
          },
        },
        newGame(puzzle),
      ),
    ).not.toThrow();
  });
});
