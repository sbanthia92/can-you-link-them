import { describe, expect, it } from "vitest";
import { packManifest } from "@cylt/engine";
import { loadData, loadGameData, pickPuzzle, untilMidnight } from "./data";
import { file, puzzle } from "./fixture.test-util";

const puzzles = [puzzle, { ...puzzle, number: 2, date: "2027-01-02" }];

describe("loadData", () => {
  it("loads latest.json, the pack it names and the puzzles", async () => {
    const files: Record<string, unknown> = {
      "/d/latest.json": packManifest(file),
      "/d/pack-3.json": file,
      "/d/puzzles.json": puzzles,
    };
    const asked: string[] = [];
    const d = await loadData("/d/", async (u) => (asked.push(u), files[u]));
    expect(d.version).toBe(3);
    expect(d.puzzles).toHaveLength(2);
    expect(d.pack.players[0]!.nationality).toBe("Norway");
    expect(asked).toContain("/d/pack-3.json");
    expect(asked).toContain("/d/numbers.json");
  });
  it("loads the shirt numbers, and plays on without them", async () => {
    const files: Record<string, unknown> = {
      "latest.json": packManifest(file),
      "pack-3.json": file,
      "puzzles.json": puzzles,
      "numbers.json": { clubs: [], players: {} },
    };
    const get = async (u: string) => files[u];
    expect((await loadData("", get)).numbers).toEqual({ clubs: [], players: {} });
    const broken = (u: string) =>
      u === "numbers.json" ? Promise.reject(new Error("404")) : get(u);
    expect((await loadData("", broken)).numbers).toBeNull();
  });
});

describe("pickPuzzle", () => {
  it("picks today's puzzle", () => {
    expect(pickPuzzle(puzzles, new Date(2027, 0, 2, 9))).toEqual({
      puzzle: puzzles[1],
      preview: false,
    });
  });
  it("shows puzzle #1 as a preview before launch", () => {
    expect(pickPuzzle(puzzles, new Date(2026, 11, 14))).toEqual({
      puzzle: puzzles[0],
      preview: true,
    });
  });
  it("takes ?date= for another day", () => {
    expect(pickPuzzle(puzzles, new Date(2026, 11, 14), "?date=2027-01-02")?.puzzle.number).toBe(2);
  });
  it("is null after the last puzzle", () => {
    expect(pickPuzzle(puzzles, new Date(2027, 5, 1))).toBeNull();
  });
});

describe("untilMidnight", () => {
  it("counts down to the device's midnight", () => {
    expect(untilMidnight(new Date(2027, 0, 1, 22, 30, 5))).toBe("1:29:55");
  });
});

describe("loadGameData", () => {
  const data = { version: 9 } as never;
  it("loads the bundled data on the website", async () => {
    const asked: (string | undefined)[] = [];
    await loadGameData(false, "https://x/", async (b) => (asked.push(b), data));
    expect(asked).toEqual([undefined]);
  });
  it("asks the website first in the app", async () => {
    const asked: (string | undefined)[] = [];
    await loadGameData(true, "https://x/", async (b) => (asked.push(b), data));
    expect(asked).toEqual(["https://x/data/"]);
  });
  it("falls back to the bundled data when offline", async () => {
    const asked: (string | undefined)[] = [];
    const got = await loadGameData(true, "https://x/", async (b) => {
      asked.push(b);
      if (b) throw new Error("offline");
      return data;
    });
    expect(got).toBe(data);
    expect(asked).toEqual(["https://x/data/", undefined]);
  });
});
