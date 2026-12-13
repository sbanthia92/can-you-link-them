import { describe, expect, it } from "vitest";
import type { PackPlayer } from "./club-pairs";
import { sharedClubs, stintsAt, yearsNeeded } from "./club-pairs";

const player = (id: string, clubs: [string, number, number | null, boolean?][]): PackPlayer => ({
  id,
  name: id,
  clubs: clubs.map(([club, from, to, loan]) => ({ club, name: club, from, to, loan: !!loan })),
});
const A = player("A", [
  ["C", 2012, 2015],
  ["Z", 2013, 2014, true],
  ["D", 2016, null],
]);
const B = player("B", [
  ["C", 2014, 2016],
  ["D", 2010, 2011],
]);

describe("club pairs", () => {
  it("lists a player's stints at one club", () => {
    expect(stintsAt(A, "Z")).toEqual([{ from: 2013, to: 2014, loan: true }]);
  });
  it("finds clubs where year ranges meet", () => {
    expect(sharedClubs(A, B, 2026)).toEqual(["C"]);
  });
  it("lists the season years needed, one either side", () => {
    expect(yearsNeeded([[A, B]], "C", 2026)).toEqual([2013, 2014, 2015]);
  });
});
