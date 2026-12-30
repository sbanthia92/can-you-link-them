import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookAlike, matchName, specialOf, withSpecial } from "./special";

const puzzle = { number: 1, date: "2027-01-10", start: "S", end: "E" };
const special = {
  competition: "Cup",
  start: { club: "A", color: "#c0262f", text: "#ffffff" },
  end: { club: "B", color: "#2559c9", text: "#ffffff" },
};

const file = new URL("../public/data/puzzles.json", import.meta.url);

describe("specials", () => {
  it("in puzzles.json, have a competition and both clubs, each club always in the same colours", () => {
    const all = JSON.parse(readFileSync(file, "utf8")) as (typeof puzzle)[];
    const specials = all.map(specialOf).filter((s) => s !== null);
    expect(specials.length).toBeGreaterThan(0);
    const colours = new Map<string, string>();
    for (const { special: s } of all as { special?: typeof special }[]) {
      if (!s) continue;
      expect(s.competition).toBeTruthy();
      for (const side of [s.start, s.end]) {
        expect(side.club).toBeTruthy();
        expect(side.color).toMatch(/^#[0-9a-f]{6}$/);
        expect(side.text).toMatch(/^#[0-9a-f]{6}$/);
        const pair = `${side.color} ${side.text}`;
        expect(colours.get(side.club) ?? pair).toBe(pair);
        colours.set(side.club, pair);
      }
    }
  });
  it("finds the big game of a puzzle, or null on a normal day", () => {
    expect(specialOf({ ...puzzle, special } as typeof puzzle)).toEqual(special);
    expect(specialOf(puzzle)).toBeNull();
  });
  it("swaps the away club's colours only when the two clubs look alike", () => {
    const red = { club: "C", color: "#c0262f", text: "#ffffff" };
    const white = { club: "D", color: "#ffffff", text: "#132257" };
    const kits = (start: typeof red, end: typeof red) =>
      specialOf({ ...puzzle, special: { ...special, start, end } } as typeof puzzle)!;
    expect(kits(special.start, red).start).toEqual(special.start);
    expect(kits(special.start, red).end).toEqual({ club: "C", color: "#ffffff", text: "#c0262f" });
    expect(kits(white, { ...white, club: "E" }).end.color).toBe("#132257");
    expect(kits(red, white).end).toEqual(white);
    expect(lookAlike("#c0262f", "#a50044")).toBe(true);
    expect(lookAlike("#2559c9", "#7ab8e6")).toBe(false);
  });
  it("names the match, and adds it under the game's name in the shared text", () => {
    expect(matchName(special)).toBe("A vs B");
    expect(withSpecial("Game · Jan 10\n⭐⭐\nurl", special)).toBe(
      "Game · Jan 10\nBig game: A vs B\n⭐⭐\nurl",
    );
    expect(withSpecial("Game · Jan 10\n⭐⭐", null)).toBe("Game · Jan 10\n⭐⭐");
  });
});
