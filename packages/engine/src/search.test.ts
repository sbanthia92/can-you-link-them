import { describe, expect, it } from "vitest";
import { pack } from "./fixture.test-util";
import { editDistance, search } from "./search";

const ids = (q: string, limit?: number) => search(pack, q, limit).map((p) => p.id);

describe("search", () => {
  it("needs 2 letters", () => {
    expect(ids("m")).toEqual([]);
    expect(ids("mi").length).toBeGreaterThan(0);
  });
  it("ignores accents and case", () => expect(ids("ODEGAARD")).toEqual(["A1"]));
  it("ranks exact, then word starts, then contains, each by fame", () => {
    expect(ids("mid one")).toEqual(["M1"]);
    // "Mid One" and "Mid Two" start with "mid"; the more famous comes first
    expect(ids("mid")).toEqual(["M1", "M2"]);
    // "one": word starts in Mid One and Carl One, then inside "Lone Wolf"
    expect(ids("one")).toEqual(["M1", "C1", "L"]);
  });
  it("matches words in any order", () => expect(ids("one carl")).toEqual(["C1"]));
  it("finds text inside a name", () => expect(ids("olf")).toEqual(["L"]));
  it("finds a name typed without spaces", () => expect(ids("lonewolf")).toEqual(["L"]));
  it("caps results", () => expect(ids("an", 2)).toHaveLength(2));
});

describe("typos", () => {
  it("ranks close spellings with contains, by fame", () => {
    // "olf" is inside "Lone Wolf"; "xavu" is a typo of Xavi
    expect(ids("wolf")).toEqual(["L"]);
  });
  it("finds close spellings", () => {
    expect(ids("odegard")).toEqual(["A1"]); // one letter missing
    expect(ids("xavu")).toEqual(["X"]); // one letter wrong
    expect(ids("lnoe wolf")).toEqual(["L"]); // two letters swapped
  });
  it("allows no typos in short words", () => expect(ids("mic")).toEqual([]));
});

describe("editDistance", () => {
  it("counts changes, inserts, deletes and swaps", () => {
    expect(editDistance("kane", "kane")).toBe(0);
    expect(editDistance("kane", "kahe")).toBe(1);
    expect(editDistance("kane", "kne")).toBe(1);
    expect(editDistance("kane", "akne")).toBe(1);
    expect(editDistance("kane", "xyzw", 2)).toBe(3);
  });
});
