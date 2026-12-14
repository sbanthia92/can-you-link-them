import { describe, expect, it } from "vitest";
import { pack } from "./fixture.test-util";
import { search } from "./search";

const ids = (q: string, limit?: number) => search(pack, q, limit).map((p) => p.id);

describe("search", () => {
  it("needs 2 letters", () => {
    expect(ids("m")).toEqual([]);
    expect(ids("mi").length).toBeGreaterThan(0);
  });
  it("ignores accents and case", () => expect(ids("ODEGAARD")).toEqual(["A1"]));
  it("ranks exact, then starts-with, then word match, then by fame", () => {
    expect(ids("mid one")).toEqual(["M1"]);
    // "Mid One" and "Mid Two" start with "mid"; the more famous comes first
    expect(ids("mid")).toEqual(["M1", "M2"]);
    // "one": word starts in Mid One and Carl One, then inside "Lone Wolf"
    expect(ids("one")).toEqual(["M1", "C1", "L"]);
  });
  it("matches words in any order", () => expect(ids("one carl")).toEqual(["C1"]));
  it("finds text inside a name", () => expect(ids("olf")).toEqual(["L"]));
  it("caps results", () => expect(ids("an", 2)).toHaveLength(2));
});
