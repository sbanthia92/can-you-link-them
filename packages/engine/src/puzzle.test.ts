import { describe, expect, it } from "vitest";
import { pack, puzzle } from "./fixture.test-util";
import { dailyPuzzle, isValidPuzzle, localDate } from "./puzzle";

describe("localDate", () => {
  it("uses the device's local date", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("dailyPuzzle", () => {
  const list = [puzzle, { ...puzzle, number: 8, date: "2026-12-15" }];
  it("picks today's puzzle", () => {
    expect(dailyPuzzle(list, new Date(2026, 11, 15, 0, 1))?.number).toBe(8);
  });
  it("is null when none is set", () => {
    expect(dailyPuzzle(list, new Date(2027, 0, 1))).toBeNull();
  });
});

describe("isValidPuzzle", () => {
  it("is true when a 3-player answer exists", () => expect(isValidPuzzle(pack, puzzle)).toBe(true));
  it("is false otherwise", () => {
    expect(isValidPuzzle(pack, { start: "S", end: "L" })).toBe(false);
    expect(isValidPuzzle(pack, { start: "S", end: "S" })).toBe(false);
  });
});
