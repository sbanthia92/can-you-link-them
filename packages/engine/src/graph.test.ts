import { describe, expect, it } from "vitest";
import { file, pack } from "./fixture.test-util";
import { areTeammates, bestAnswer, checkLink, findAnswer, shortestPath } from "./graph";
import { loadPack } from "./pack";

describe("checkLink", () => {
  it("gives the club and season both ways", () => {
    expect(checkLink(pack, "S", "A1")).toEqual({ club: "Chelsea", season: 2010 });
    expect(checkLink(pack, "A1", "S")).toEqual({ club: "Chelsea", season: 2010 });
  });
  it("is null for non-teammates, self and unknown players", () => {
    expect(checkLink(pack, "S", "E")).toBeNull();
    expect(checkLink(pack, "S", "S")).toBeNull();
    expect(checkLink(pack, "S", "nope")).toBeNull();
  });
});

describe("shortestPath", () => {
  it("finds a shortest chain", () =>
    expect(shortestPath(pack, "S", "E")).toEqual(["S", "X", "C2", "E"]));
  it("handles the same player", () => expect(shortestPath(pack, "S", "S")).toEqual(["S"]));
  it("is null with no chain or unknown players", () => {
    expect(shortestPath(pack, "S", "L")).toBeNull();
    expect(shortestPath(pack, "S", "nope")).toBeNull();
  });
});

describe("findAnswer", () => {
  it("finds 3 different middle players, most famous middle first", () => {
    expect(findAnswer(pack, "S", "E")).toEqual(["A1", "M1", "C1"]);
  });
  it("keeps the player's wishes when it can", () => {
    expect(findAnswer(pack, "S", "E", [null, "M2", null])).toEqual(["A2", "M2", "C2"]);
    expect(findAnswer(pack, "S", "E", ["A2", null, null])).toEqual(["A2", "M2", "C2"]);
  });
  it("drops wishes that cannot work", () => {
    expect(findAnswer(pack, "S", "E", ["A1", "M2", null])).toEqual(["A1", "M1", "C1"]);
  });
  it("never reuses the start or end", () => {
    // S-X-E plus S-Y, Y-E: the only 4-link walks reuse S or E
    const tiny = loadPack({
      ...file,
      players: [...file.players, ["Y", "Y", 5]],
      links: [
        ["S", "X", "a", 2010],
        ["X", "E", "a", 2010],
        ["S", "Y", "b", 2010],
        ["Y", "E", "b", 2010],
      ],
    });
    expect(findAnswer(tiny, "S", "E")).toBeNull();
  });
  it("is null with no answer or bad players", () => {
    expect(findAnswer(pack, "S", "L")).toBeNull();
    expect(findAnswer(pack, "S", "S")).toBeNull();
    expect(findAnswer(pack, "S", "nope")).toBeNull();
  });
  it("finds the only answer even when middle can't repeat the first", () => {
    // S-A, A-M, M-C, C-E, plus A-E: answer must be A, M, C
    const p = loadPack({
      ...file,
      links: [
        ["S", "A1", "a", 2010],
        ["A1", "M1", "a", 2010],
        ["M1", "C1", "a", 2010],
        ["C1", "E", "a", 2010],
        ["A1", "E", "a", 2010],
      ],
    });
    expect(findAnswer(p, "S", "E")).toEqual(["A1", "M1", "C1"]);
  });
});

describe("bestAnswer", () => {
  it("gives a shortest answer's middle players", () => {
    expect(bestAnswer(pack, "S", "E")).toEqual(["X", "C2"]);
  });
  it("falls back to a 3-player answer when the shortest has fewer than 2", () => {
    expect(bestAnswer(pack, "S", "M1")).toBeNull(); // no 3-player answer to M1
    expect(bestAnswer(pack, "S", "L")).toBeNull();
  });
});

describe("areTeammates", () => {
  it("is true for a link either way round, false otherwise", () => {
    expect(areTeammates(pack, "S", "A1")).toBe(true);
    expect(areTeammates(pack, "A1", "S")).toBe(true);
    expect(areTeammates(pack, "S", "E")).toBe(false);
    expect(areTeammates(pack, "S", "S")).toBe(false);
    expect(areTeammates(pack, "S", "nobody")).toBe(false);
  });
});
