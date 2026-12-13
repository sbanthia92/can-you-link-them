import { describe, expect, it } from "vitest";
import { DAY, dateRange } from "../spike/dates";
import type { ClubRow, ClubSeason, Days } from "./club-presence";
import { intersect, neverTogether, offSeasons, presence, subtract } from "./club-presence";

const day = (iso: string) => dateRange(iso, DAY)![0];
const d = (date: string, precision = DAY) => ({ date, precision });
const range = (a: string, b: string): Days => [day(a), day(b)];
const TODAY = day("2026-12-13");

describe("subtract and intersect", () => {
  it("cuts a hole, trims an end, or leaves a range alone", () => {
    expect(subtract([[1, 10]], [4, 6])).toEqual([
      [1, 3],
      [7, 10],
    ]);
    expect(subtract([[1, 10]], [8, 20])).toEqual([[1, 7]]);
    expect(subtract([[1, 10]], [11, 20])).toEqual([[1, 10]]);
    expect(subtract([[5, 6]], [1, 10])).toEqual([]);
  });
  it("finds shared days", () => {
    expect(intersect([[1, 10]], [[5, 20]])).toEqual([[5, 10]]);
    expect(intersect([[1, 4]], [[5, 20]])).toEqual([]);
  });
});

describe("presence", () => {
  it("uses year ends when no dated transfer is known", () => {
    expect(presence([{ from: 2012, to: 2015, loan: false }], [], TODAY)).toEqual([
      range("2012-01-01", "2015-12-31"),
    ]);
  });
  it("runs to today for a current stint", () => {
    expect(presence([{ from: 2024, to: null, loan: false }], [], TODAY)).toEqual([
      [day("2024-01-01"), TODAY],
    ]);
  });
  it("narrows to dated arrival and departure in the stint's first and last year", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "in", loan: false, date: d("2014-01-26") },
      { player: "A", dir: "out", loan: false, date: d("2016-08-06") },
      // A date in another year says nothing about this stint's ends.
      { player: "A", dir: "out", loan: false, date: d("2015-02-02") },
    ];
    expect(presence([{ from: 2014, to: 2016, loan: false }], rows, TODAY)).toEqual([
      range("2014-01-26", "2016-08-06"),
    ]);
  });
  it("takes the widest reading when a year has two dated rows", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "in", loan: false, date: d("2014-07-01") },
      { player: "A", dir: "in", loan: false, date: d("2014-01-10") },
    ];
    expect(presence([{ from: 2014, to: 2014, loan: false }], rows, TODAY)[0]![0]).toBe(
      day("2014-01-10"),
    );
  });
  it("cuts out day-exact loans away, keeping both edge days", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "out", loan: true, date: d("2013-07-24"), until: d("2014-06-30") },
    ];
    expect(presence([{ from: 2013, to: 2014, loan: false }], rows, TODAY)).toEqual([
      range("2013-01-01", "2013-07-24"),
      range("2014-06-30", "2014-12-31"),
    ]);
  });
  it("ignores loans away without a day-exact end, and loans away as departures", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "out", loan: true, date: d("2014-07-05") },
      { player: "A", dir: "out", loan: true, date: d("2014-07", 10), until: d("2015-06-30") },
    ];
    expect(presence([{ from: 2014, to: 2014, loan: false }], rows, TODAY)).toEqual([
      range("2014-01-01", "2014-12-31"),
    ]);
  });
  it("ends a loan stint here at the loan's end", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "in", loan: true, date: d("2014-08-29"), until: d("2015-01-05") },
    ];
    expect(presence([{ from: 2014, to: 2015, loan: true }], rows, TODAY)).toEqual([
      range("2014-08-29", "2015-01-05"),
    ]);
  });
});

const season = (startYear: number, first: string, last: string): ClubSeason => ({
  title: `${startYear} season`,
  startYear,
  found: true,
  first,
  last,
  rows: [],
});

describe("offSeasons", () => {
  it("gives the summer gap between back-to-back seasons, inside June and July", () => {
    expect(
      offSeasons([
        season(2014, "2014-07-20", "2015-05-24"),
        season(2013, "2013-07-15", "2014-05-11"),
      ]),
    ).toEqual([range("2014-06-01", "2014-07-19")]);
  });
  it("keeps a late final or summer tournament inside the season", () => {
    expect(
      offSeasons([
        season(2024, "2024-07-20", "2025-07-13"),
        season(2025, "2025-08-10", "2026-05-24"),
      ]),
    ).toEqual([range("2025-07-14", "2025-07-31")]);
  });
  it("gives no gap for missing pages, pages without matches or a skipped season", () => {
    const missing = { ...season(2014, "2014-07-20", "2015-05-24"), found: false };
    const noMatches: ClubSeason = { ...season(2014, "", ""), first: undefined, last: undefined };
    expect(offSeasons([season(2013, "2013-07-15", "2014-05-11"), missing])).toEqual([]);
    expect(offSeasons([season(2013, "2013-07-15", "2014-05-11"), noMatches])).toEqual([]);
    expect(
      offSeasons([
        season(2012, "2012-07-15", "2013-05-11"),
        season(2014, "2014-07-20", "2015-05-24"),
      ]),
    ).toEqual([]);
  });
});

describe("neverTogether", () => {
  it("is true only when shared days all fall in an off-season", () => {
    const a = [range("2014-01-26", "2015-02-01")];
    const b = [range("2012-01-01", "2014-07-04")];
    expect(neverTogether(a, b, [])).toBe(false);
    expect(
      neverTogether(a, [range("2014-06-30", "2014-07-04")], [range("2014-06-01", "2014-07-19")]),
    ).toBe(true);
    expect(neverTogether(a, [range("2016-01-01", "2016-02-01")], [])).toBe(true);
  });
});
