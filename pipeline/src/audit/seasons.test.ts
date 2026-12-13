import { describe, expect, it } from "vitest";
import { DAY, MONTH } from "../spike/dates";
import type { TouchPair, WikiStint } from "./pairs";
import {
  bestResult,
  checkTouch,
  headingDirection,
  loanEnd,
  matchDays,
  parseDate,
  parseTransfers,
  rowLinks,
  seasonTitles,
} from "./seasons";

const PAGE = `
'''2008–09''' season text.
==Squad==
{| class="wikitable"
|-
| [[Frank Lampard]] || MF
|}
==Transfers==
===In===
{| class="wikitable"
|-
! Date !! Pos. !! Name !! From !! Fee
|-
| 1 July 2008 || MF || {{flagicon|POR}} [[Deco]] || [[FC Barcelona|Barcelona]] || £8m<ref>{{cite web|date=3 March 2001}}</ref>
|-
| rowspan="2" | {{dts|2008|8|19}} || DF || [[José Bosingwa]] || [[FC Porto|Porto]] || £16m
|-
| MF || {{sortname|Mineiro||Carlos Luciano da Silva}} || [[Hertha BSC|Hertha]] || Free
|}
===Out===
{| class="wikitable"
|-
| January 2009 || FW || [[Claudio Pizarro]] || [[Werder Bremen]] || Loan
|-
| May 30, 2009 || MF || [[Juliano Belletti]] || Released || –
|}
====Loans out====
{| class="wikitable"
|-
| 2008-08-28 || FW || [[Scott Sinclair]] || [[Charlton Athletic F.C.|Charlton]]
|}
==Statistics==
{| class="wikitable"
|-
| [[Didier Drogba]] || 14 April 2009
|}
`;

describe("seasonTitles", () => {
  it("lists both split seasons and the calendar season", () => {
    expect(seasonTitles("Chelsea F.C.", 2009)).toEqual([
      "2008–09 Chelsea F.C. season",
      "2009–10 Chelsea F.C. season",
      "2009 Chelsea F.C. season",
    ]);
  });
  it("writes the full year across a century", () => {
    expect(seasonTitles("AC Milan", 2000)[0]).toBe("1999–2000 AC Milan season");
  });
});

describe("parseDate", () => {
  it("reads day-exact formats", () => {
    expect(parseDate("1 July 2008")).toEqual({ date: "2008-07-01", precision: DAY });
    expect(parseDate("July 1, 2008")).toEqual({ date: "2008-07-01", precision: DAY });
    expect(parseDate("{{dts|2008|7|1}}")).toEqual({ date: "2008-07-01", precision: DAY });
    expect(parseDate("{{Start date|2008|07|01|df=y}}")).toEqual({
      date: "2008-07-01",
      precision: DAY,
    });
    expect(parseDate("{{dts|2008|July|1}}")).toEqual({ date: "2008-07-01", precision: DAY });
    expect(parseDate("31 Jan 2010")).toEqual({ date: "2010-01-31", precision: DAY });
    expect(parseDate("2008-08-28")).toEqual({ date: "2008-08-28", precision: DAY });
  });
  it("keeps month precision when there is no day", () => {
    expect(parseDate("January 2009")).toEqual({ date: "2009-01-01", precision: MONTH });
    expect(parseDate("{{dts|2009|1}}")).toEqual({ date: "2009-01-01", precision: MONTH });
  });
  it("returns null without a date", () => {
    expect(parseDate("Free transfer")).toBeNull();
    expect(parseDate("2009")).toBeNull();
  });
});

describe("rowLinks", () => {
  it("keeps link targets in order and reads sortname", () => {
    expect(rowLinks("[[Deco]] || [[FC Barcelona|Barcelona]]")).toEqual(["Deco", "FC Barcelona"]);
    expect(rowLinks("{{sortname|Frank|Lampard}}")).toEqual(["Frank Lampard"]);
    expect(rowLinks("{{sortname|Ali|Ahmed|Ali Ahmed (footballer)}}")).toEqual([
      "Ali Ahmed (footballer)",
    ]);
    expect(rowLinks("{{sortname|No|Link|nolink=1}}")).toEqual([]);
    expect(rowLinks("[[File:Flag.svg]] [[Deco]]")).toEqual(["Deco"]);
  });
});

describe("headingDirection", () => {
  it("reads in, out and loans", () => {
    expect(headingDirection("In")).toEqual({ dir: "in", loan: false });
    expect(headingDirection("Arrivals")).toEqual({ dir: "in", loan: false });
    expect(headingDirection("Departures")).toEqual({ dir: "out", loan: false });
    expect(headingDirection("Loans out")).toEqual({ dir: "out", loan: true });
    expect(headingDirection("Summer")).toBeNull();
  });
});

describe("parseTransfers", () => {
  const rows = parseTransfers(PAGE);
  it("reads only the transfer section", () => {
    const players = rows.map((r) => r.links[0]);
    expect(players).toEqual([
      "Deco",
      "José Bosingwa",
      "Carlos Luciano da Silva",
      "Claudio Pizarro",
      "Juliano Belletti",
      "Scott Sinclair",
    ]);
  });
  it("takes dates from cells, not from references", () => {
    expect(rows[0]!.date).toEqual({ date: "2008-07-01", precision: DAY });
  });
  it("carries a rowspan date to the next row", () => {
    expect(rows[2]!.date).toEqual({ date: "2008-08-19", precision: DAY });
  });
  it("marks direction and loans from headings", () => {
    expect(rows[0]!.dir).toBe("in");
    expect(rows[3]!.dir).toBe("out");
    expect(rows[5]).toMatchObject({ dir: "out", loan: true });
  });
  it("keeps loan status under nested headings", () => {
    const page = `==Transfers==\n===Loans===\n====In====\n{|\n|-\n| 1 July 2008 || [[A B]]\n|}\n==Other==`;
    expect(parseTransfers(page)).toEqual([
      { dir: "in", loan: true, links: ["A B"], date: { date: "2008-07-01", precision: DAY } },
    ]);
  });
  it("reads direction from a table caption", () => {
    const page = `==Transfers==\n{|\n|+ Transfers out\n|-\n| 2 Feb 2010 || [[C D]]\n|}`;
    expect(parseTransfers(page)[0]).toMatchObject({ dir: "out", links: ["C D"] });
  });
  it("skips tables with no direction", () => {
    expect(parseTransfers(`==Transfers==\n{|\n|-\n| 1 July 2008 || [[X]]\n|}`)).toEqual([]);
  });
});

const stint = (player: string, startYear: number, endYear: number | null): WikiStint => ({
  player,
  clubQid: "Q1",
  clubTitle: "Club",
  startYear,
  endYear,
  loan: false,
});
// A left in 2008, B joined in 2008.
const pair: TouchPair = { a: stint("A", 2004, 2008), b: stint("B", 2008, 2012), year: 2008 };
const d = (date: string, precision = DAY) => ({ date, precision });

describe("checkTouch", () => {
  it("stays unproven with no dates", () => {
    expect(checkTouch(pair, {}, 2026)).toBe("unproven");
  });
  it("proves overlap when B arrived before A left", () => {
    const r = checkTouch(
      pair,
      { a: { in: [], out: [d("2008-08-31")] }, b: { in: [d("2008-07-01")], out: [] } },
      2026,
    );
    expect(r).toBe("proven");
  });
  it("rules out overlap when A left before B arrived", () => {
    const r = checkTouch(
      pair,
      { a: { in: [], out: [d("2008-06-30")] }, b: { in: [d("2008-07-01")], out: [] } },
      2026,
    );
    expect(r).toBe("none");
  });
  it("needs only one side when that is enough", () => {
    // B arrived in January; A could have left any time in 2008, so not proven.
    expect(checkTouch(pair, { b: { in: [d("2008-01-15")], out: [] } }, 2026)).toBe("unproven");
  });
  it("uses months when they settle it", () => {
    const r = checkTouch(
      pair,
      {
        a: { in: [], out: [d("2008-08-01", MONTH)] },
        b: { in: [d("2008-01-01", MONTH)], out: [] },
      },
      2026,
    );
    expect(r).toBe("proven");
  });
  it("does not prove with same-month dates", () => {
    const r = checkTouch(
      pair,
      {
        a: { in: [], out: [d("2008-07-01", MONTH)] },
        b: { in: [d("2008-07-01", MONTH)], out: [] },
      },
      2026,
    );
    expect(r).toBe("unproven");
  });
  it("uses the earliest departure to prove (a loan out ends presence)", () => {
    const t = {
      a: { in: [], out: [d("2008-08-31"), d("2008-01-10")] },
      b: { in: [d("2008-07-01")], out: [] },
    };
    expect(checkTouch(pair, t, 2026)).toBe("unproven");
  });
  it("ignores dates from other years", () => {
    const t = { a: { in: [], out: [d("2007-08-31")] }, b: { in: [d("2009-07-01")], out: [] } };
    expect(checkTouch(pair, t, 2026)).toBe("unproven");
  });
  it("never proves while a player is away on loan that year", () => {
    const t = { a: { in: [], out: [d("2008-08-31")] }, b: { in: [d("2008-07-01")], out: [] } };
    expect(checkTouch(pair, t, 2026, { a: true, b: false })).toBe("unproven");
  });
});

describe("bestResult", () => {
  it("takes proven over anything, none only if all are none", () => {
    expect(bestResult(["unproven", "proven"])).toBe("proven");
    expect(bestResult(["none", "none"])).toBe("none");
    expect(bestResult(["none", "unproven"])).toBe("unproven");
    expect(bestResult([])).toBe("unproven");
  });
});

describe("loanEnd", () => {
  it("reads a day-exact start and end", () => {
    expect(loanEnd("| 5 July 2014 || MF || [[A]] || [[B]] || 30 June 2015")).toEqual(
      d("2015-06-30"),
    );
  });
  it("reads end of season with the season's end year", () => {
    expect(loanEnd("| 1 Aug 2014 || [[A]] || [[B]] || End of season", 2015)).toEqual(
      d("2015-06-30"),
    );
    expect(loanEnd("| 1 Aug 2014 || [[A]] || [[B]] || End of season")).toBeUndefined();
  });
  it("gives nothing for a single date, month dates or an end before the start", () => {
    expect(loanEnd("| MF || [[A]] || [[B]] || 30 June 2015")).toBeUndefined();
    expect(loanEnd("| July 2014 || [[A]] || June 2015")).toBeUndefined();
    expect(loanEnd("| 5 July 2014 || [[A]] || 1 July 2014")).toBeUndefined();
  });
  it("is added to loan rows by parseTransfers", () => {
    const page = "==Loans out==\n{|\n|-\n| 5 July 2014 || [[A]] || [[B]] || 30 June 2015\n|}";
    expect(parseTransfers(page)[0]).toMatchObject({ loan: true, until: d("2015-06-30") });
  });
});

describe("matchDays", () => {
  it("lists day-exact dates of football boxes only, sorted", () => {
    const page = [
      "{{Football box collapsible\n|date = 24 May 2015\n|team1 = A}}",
      "{{footballbox\n| date = {{Start date|2014|8|18}}\n}}",
      "| date = 1 January 2015",
    ].join("\n");
    expect(matchDays(page)).toEqual(["2014-08-18", "2015-05-24"]);
  });
});
