import { describe, expect, it } from "vitest";
import { bestClub, line } from "./match-clubs";

const day = (i: number) => `1985-01-${String(i + 10)}`;
const squad = Array.from({ length: 8 }, (_, i) => ({ name: `A P${i}`, born: day(i) }));
const list = (n: number, played = true) =>
  Array.from({ length: n }, (_, i) => ({ name: `X${i}`, born: day(i), played }));

describe("bestClub", () => {
  it("picks the club that shares the most players", () => {
    const clubs = [
      { id: 1, players: list(6) },
      { id: 2, players: list(8) },
      { id: 3, players: [] },
    ];
    expect(bestClub(squad, clubs)?.id).toBe(2);
  });
  it("gives none when too few are shared", () => {
    expect(bestClub(squad, [{ id: 1, players: list(5) }])).toBeNull();
  });
});

describe("line", () => {
  it("counts played, no games and missing", () => {
    const api = [...list(5), ...list(7, false).slice(5)];
    expect(line("Club", squad, api)).toBe(
      "Club: API has 5 who played; of our 8: played 5, no games 2, not in API 1 (A P7)",
    );
  });
});
