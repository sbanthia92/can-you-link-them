import { describe, expect, it } from "vitest";
import { DAY, YEAR } from "../spike/dates";
import type { RawStint } from "../wikidata/raw";
import type { PackPlayer } from "./club-pairs";
import { LOAN, wikidataRows } from "./wikidata-rows";

const P: PackPlayer = {
  id: "P",
  name: "P",
  clubs: [
    { club: "C", name: "Chelsea", from: 2012, to: 2015, loan: false },
    { club: "Z", name: "Zulte", from: 2012, to: 2014, loan: true },
  ],
};
const stint = (
  team: string,
  start: string,
  sp: number,
  end: string,
  ep: number,
  acq: string | null,
): RawStint => ({
  player: "P",
  team,
  start,
  startPrecision: sp,
  end,
  endPrecision: ep,
  acquisition: acq,
});

describe("wikidataRows", () => {
  const rows = wikidataRows(
    [P],
    [
      stint("C", "2012-07-24", DAY, "2015-07-01", DAY, null),
      stint("Z", "2012-08-31", DAY, "2014-06-30", DAY, LOAN),
      stint("X", "2013-01-01", YEAR, "2014-01-01", YEAR, LOAN),
    ],
    new Map(),
    2026,
  );
  it("turns exact join and leave dates into rows", () => {
    expect(rows.get("C|P")).toContainEqual({
      player: "P",
      dir: "in",
      loan: false,
      date: { date: "2012-07-24", precision: DAY },
    });
    expect(rows.get("C|P")).toContainEqual({
      player: "P",
      dir: "out",
      loan: false,
      date: { date: "2015-07-01", precision: DAY },
    });
  });
  it("turns an exact loan elsewhere into a loan away from the parent club", () => {
    expect(rows.get("C|P")).toContainEqual({
      player: "P",
      dir: "out",
      loan: true,
      date: { date: "2012-08-31", precision: DAY },
      until: { date: "2014-06-30", precision: DAY },
    });
  });
  it("marks arrivals at a loan club as loans, and skips year-only loans", () => {
    expect(rows.get("Z|P")?.[0]).toMatchObject({ dir: "in", loan: true });
    expect([...rows.values()].flat().filter((r) => r.loan && r.dir === "out")).toHaveLength(1);
  });
});
