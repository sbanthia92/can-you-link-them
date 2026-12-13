import { describe, expect, it } from "vitest";
import { DAY, dateRange } from "../spike/dates";
import type { ClubRow, ClubSeason, Days } from "./club-presence";
import {
  intersect,
  merge,
  neverTogether,
  offSeasons,
  presence,
  subtract,
  surePresence,
  together,
} from "./club-presence";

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

describe("merge", () => {
  it("joins overlapping and touching ranges so days count once", () => {
    expect(
      merge([
        [10, 20],
        [1, 5],
        [6, 8],
        [15, 30],
      ]),
    ).toEqual([
      [1, 8],
      [10, 30],
    ]);
  });
  it("lets together count a day once when two sources overlap", () => {
    const a: Days[] = [
      [1, 4],
      [1, 4],
    ];
    expect(together(a, [[1, 4]], a, [[1, 4]])).toBe("unsure");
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

describe("surePresence", () => {
  it("keeps only the inside years when no dates are known", () => {
    expect(surePresence([{ from: 2012, to: 2015, loan: false }], [], [], TODAY)).toEqual([
      range("2012-12-31", "2015-01-01"),
    ]);
  });
  it("narrows to the latest arrival and earliest departure in the end years", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "in", loan: false, date: d("2014-01-26") },
      { player: "A", dir: "out", loan: false, date: d("2015-02-02") },
    ];
    expect(surePresence([{ from: 2014, to: 2015, loan: false }], rows, [], TODAY)).toEqual([
      range("2014-01-26", "2015-02-02"),
    ]);
  });
  it("cuts dated loans whole, including both end days", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "out", loan: true, date: d("2013-07-24"), until: d("2014-06-30") },
    ];
    const loans = [{ from: 2013, to: 2014 }];
    expect(surePresence([{ from: 2012, to: 2016, loan: false }], rows, loans, TODAY)).toEqual([
      range("2012-12-31", "2013-07-23"),
      range("2014-07-01", "2016-01-01"),
    ]);
  });
  it("cuts a loan with no end day to the end of its career-list loan, else the season", () => {
    const rows: ClubRow[] = [{ player: "A", dir: "out", loan: true, date: d("2013-08-01") }];
    expect(
      surePresence(
        [{ from: 2012, to: 2017, loan: false }],
        rows,
        [{ from: 2013, to: 2014 }],
        TODAY,
      ),
    ).toEqual([range("2012-12-31", "2013-07-31"), range("2015-01-01", "2017-01-01")]);
    expect(surePresence([{ from: 2012, to: 2017, loan: false }], rows, [], TODAY)).toEqual([
      range("2012-12-31", "2013-07-31"),
      range("2014-07-01", "2017-01-01"),
    ]);
  });
  it("cuts a long career-list loan whole when a dated row covers only its first part", () => {
    const rows: ClubRow[] = [
      { player: "A", dir: "out", loan: true, date: d("2018-01-12"), until: d("2018-06-30") },
    ];
    expect(
      surePresence(
        [{ from: 2015, to: 2020, loan: false }],
        rows,
        [{ from: 2018, to: 2020 }],
        TODAY,
      ),
    ).toEqual([range("2015-12-31", "2018-01-11")]);
  });
  it("cuts whole years for a career-list loan with no dated row", () => {
    expect(
      surePresence([{ from: 2010, to: 2016, loan: false }], [], [{ from: 2012, to: 2013 }], TODAY),
    ).toEqual([range("2010-12-31", "2011-12-31"), range("2014-01-01", "2016-01-01")]);
  });
});

describe("together", () => {
  const a = [range("2014-01-26", "2015-02-02")];
  it("is linked when sure times meet", () => {
    expect(together(a, [range("2014-08-01", "2014-09-01")], [], [])).toBe("linked");
  });
  it("is not linked when even the widest times never meet", () => {
    expect(together([], [], a, [range("2016-01-01", "2016-02-01")])).toBe("not linked");
  });
  it("needs a week together, so a same-day swap is not a link", () => {
    const swap = [range("2015-02-02", "2015-08-01")];
    expect(together(a, swap, a, swap)).toBe("unsure");
    expect(together(a, [range("2015-01-27", "2015-08-01")], [], [])).toBe("linked");
  });
  it("is unsure otherwise", () => {
    expect(together([], [], a, [range("2015-01-01", "2015-03-01")])).toBe("unsure");
  });
});
