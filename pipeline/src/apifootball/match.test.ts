import { describe, expect, it } from "vitest";
import type { AfProfile, AfSquad } from "./match";
import {
  appearanceSpans,
  teamMoves,
  isCompetitive,
  normName,
  pickProfile,
  searchTerms,
  settlePair,
  sharedTeamSeasons,
} from "./match";

const prof = (id: number, name: string, birth: string | null): AfProfile => ({
  id,
  name,
  firstname: null,
  lastname: null,
  birth,
});

describe("normName", () => {
  it("drops accents and punctuation", () => {
    expect(normName("Luka Modrić")).toBe("luka modric");
    expect(normName("Martin Ødegaard")).toBe("martin odegaard");
    expect(normName("N'Golo Kanté")).toBe("n golo kante");
  });
});

describe("searchTerms", () => {
  it("tries the plain last word, then the first word", () => {
    expect(searchTerms("Luka Modrić")).toEqual(["modric", "modri", "luka"]);
  });
  it("adds the plain letters of an accented surname", () => {
    expect(searchTerms("Martin Ødegaard")).toEqual(["odegaard", "degaard", "martin"]);
    expect(searchTerms("Enzo Fernández")).toEqual(["fernandez", "fern", "enzo"]);
  });
  it("joins short surnames with the words before them", () => {
    expect(searchTerms("Edwin van der Sar")).toEqual(["der sar", "van der sar", "edwin"]);
    expect(searchTerms("Emre Can")).toEqual(["emre can", "emre"]);
    expect(searchTerms("Jonathan Tah")).toEqual(["jonathan tah", "jonathan"]);
  });
  it("handles one-word names and brackets", () => {
    expect(searchTerms("Neymar")).toEqual(["neymar"]);
    expect(searchTerms("Rodri (footballer, born 1996)")).toEqual(["rodri"]);
  });
  it("only gives letters and spaces, 4+ long", () => {
    expect(searchTerms("Son Heung-min")).toEqual(["heung min"]);
    expect(searchTerms("Xi Li")).toEqual(["xi li"]);
  });
});

describe("pickProfile", () => {
  it("picks the one profile with the same birth date", () => {
    const c = [prof(1, "L. Messi", "1987-06-24"), prof(2, "M. Messi", "1990-01-01")];
    expect(pickProfile(c, { name: "Lionel Messi", birth: "1987-06-24" })?.id).toBe(1);
  });
  it("returns null when no birth date matches", () => {
    expect(
      pickProfile([prof(1, "X", "1980-01-01")], { name: "X", birth: "1987-06-24" }),
    ).toBeNull();
  });
  it("uses a name word to break a birth-date tie", () => {
    const c = [prof(1, "A. Silva", "1990-05-05"), prof(2, "B. Costa", "1990-05-05")];
    expect(pickProfile(c, { name: "Bruno Costa", birth: "1990-05-05" })?.id).toBe(2);
  });
  it("prefers the first name when two share surname and birth date", () => {
    const c = [
      { id: 1, name: "F. de Jong", firstname: "Frenkie", lastname: "de Jong", birth: "1997-05-12" },
      {
        id: 2,
        name: "Jordan de Jong",
        firstname: "Jordan",
        lastname: "de Jong",
        birth: "1997-05-12",
      },
    ];
    expect(pickProfile(c, { name: "Frenkie de Jong", birth: "1997-05-12" })?.id).toBe(1);
  });
  it("returns null when the tie cannot be broken", () => {
    const c = [prof(1, "A. Silva", "1990-05-05"), prof(2, "B. Silva", "1990-05-05")];
    expect(pickProfile(c, { name: "Carlos Silva", birth: "1990-05-05" })).toBeNull();
  });
  it("counts the same profile twice as one", () => {
    const c = [prof(1, "L. Messi", "1987-06-24"), prof(1, "L. Messi", "1987-06-24")];
    expect(pickProfile(c, { name: "Lionel Messi", birth: "1987-06-24" })?.id).toBe(1);
  });
});

describe("sharedTeamSeasons", () => {
  const none = () => false;
  it("checks every season in the years at clubs both are listed for", () => {
    const a = [{ teamId: 529, seasons: [2014, 2015, 2016, 2017, 2018] }];
    // API-Football's list for B misses his second spell (2017)
    const b = [{ teamId: 529, seasons: [2014] }];
    expect(sharedTeamSeasons(a, b, 2017, 2018, none)).toEqual([
      { teamId: 529, season: 2016 },
      { teamId: 529, season: 2017 },
      { teamId: 529, season: 2018 },
    ]);
  });
  it("drops national teams and other clubs", () => {
    const a = [
      { teamId: 26, seasons: [2010] },
      { teamId: 1, seasons: [2010] },
    ];
    const b = [
      { teamId: 26, seasons: [2010] },
      { teamId: 2, seasons: [2010] },
    ];
    expect(sharedTeamSeasons(a, b, 2010, 2010, (t) => t === 26)).toEqual([]);
  });
});

describe("settlePair", () => {
  const shared = [{ teamId: 1, season: 2010 }];
  const sq = (fixtureId: number, squad: number[] | null): AfSquad => ({
    fixtureId,
    teamId: 1,
    season: 2010,
    squad,
  });
  it("links when one fixture lists both, bench included", () => {
    expect(settlePair(10, 20, shared, [sq(1, [10]), sq(2, [10, 20])])).toEqual({
      kind: "linked",
      fixtureId: 2,
    });
  });
  it("is not linked when every fixture has a line-up and none lists both", () => {
    expect(settlePair(10, 20, shared, [sq(1, [10]), sq(2, [20])])).toEqual({ kind: "not linked" });
  });
  it("stays unsure when a player never shows up in the line-ups", () => {
    expect(settlePair(10, 20, shared, [sq(1, [10]), sq(2, [10])]).kind).toBe("unsure");
  });
  it("a season with no games does not hide a link found in another", () => {
    const two = [...shared, { teamId: 1, season: 2011 }];
    expect(settlePair(10, 20, two, [sq(1, [10, 20])]).kind).toBe("linked");
    expect(settlePair(10, 20, two, [sq(1, [10]), sq(2, [20])]).kind).toBe("unsure");
  });
  it("stays unsure when a line-up is missing", () => {
    expect(settlePair(10, 20, shared, [sq(1, [10]), sq(2, null)]).kind).toBe("unsure");
  });
  it("a line-up without a bench can prove a link but not rule one out", () => {
    const noBench = (id: number, squad: number[]): AfSquad => ({
      ...sq(id, squad),
      benchMissing: true,
    });
    expect(settlePair(10, 20, shared, [noBench(1, [10, 20])]).kind).toBe("linked");
    expect(settlePair(10, 20, shared, [noBench(1, [10])]).kind).toBe("unsure");
  });
  it("stays unsure with no shared team season or no fixtures", () => {
    expect(settlePair(10, 20, [], []).kind).toBe("unsure");
    expect(settlePair(10, 20, shared, []).kind).toBe("unsure");
  });
});

describe("isCompetitive", () => {
  it("drops friendlies", () => {
    expect(isCompetitive("Friendlies Clubs")).toBe(false);
    expect(isCompetitive("La Liga")).toBe(true);
    expect(isCompetitive("UEFA Champions League")).toBe(true);
  });
});

import { errorText } from "./client";

describe("errorText", () => {
  it("reads both error shapes", () => {
    expect(errorText([])).toBe("");
    expect(errorText({})).toBe("");
    expect(errorText({ rateLimit: "Too many requests" })).toBe("Too many requests");
    expect(errorText(["bad"])).toBe("bad");
  });
});

import { isFinished, pairWindow } from "./match";

describe("pairWindow", () => {
  it("spans the overlap at shared clubs", () => {
    const a = [{ club: "Q1", from: 2005, to: 2010 }];
    const b = [{ club: "Q1", from: 2010, to: 2012 }];
    expect(pairWindow(a, b, 2026)).toEqual({ from: 2010, to: 2010 });
  });
  it("treats an open stint as running to now", () => {
    expect(
      pairWindow(
        [{ club: "Q1", from: 2024, to: null }],
        [{ club: "Q1", from: 2020, to: null }],
        2026,
      ),
    ).toEqual({
      from: 2024,
      to: 2026,
    });
  });
  it("is null with no overlap", () => {
    expect(
      pairWindow(
        [{ club: "Q1", from: 2000, to: 2001 }],
        [{ club: "Q1", from: 2003, to: 2004 }],
        2026,
      ),
    ).toBeNull();
  });
});

describe("isFinished", () => {
  it("keeps played games only", () => {
    expect(isFinished("FT")).toBe(true);
    expect(isFinished("PEN")).toBe(true);
    expect(isFinished("NS")).toBe(false);
    expect(isFinished("PST")).toBe(false);
  });
});

import { clubTeamVotes, rosterSeasons } from "./match";

describe("normName extra letters", () => {
  it("handles æ, đ and ı", () => {
    expect(normName("Simon Kjær")).toBe("simon kjaer");
    expect(normName("Đorđe")).toBe("dorde");
    expect(normName("Çalhanoğlu Kılıç")).toBe("calhanoglu kilic");
  });
});

describe("clubTeamVotes", () => {
  const stint = (club: string, from: number, to: number | null) => ({ club, from, to });
  it("maps a club to the team most found players were at", () => {
    const found = [
      { clubs: [stint("Q7156", 2010, 2014)], teams: [{ teamId: 529, seasons: [2011, 2012] }] },
      {
        clubs: [stint("Q7156", 2015, 2018)],
        teams: [
          { teamId: 529, seasons: [2016] },
          { teamId: 26, seasons: [2016] },
        ],
      },
      { clubs: [stint("Q7156", 2019, null)], teams: [{ teamId: 529, seasons: [2020] }] },
    ];
    expect(clubTeamVotes(found, 2026).get("Q7156")).toBe(529);
  });
  it("leaves a club out with fewer than 2 votes", () => {
    const found = [{ clubs: [stint("Q1", 2010, 2012)], teams: [{ teamId: 5, seasons: [2011] }] }];
    expect(clubTeamVotes(found, 2026).has("Q1")).toBe(false);
  });
});

describe("rosterSeasons", () => {
  it("tries the last two seasons of mapped stints, newest first, 2008 on", () => {
    const clubs = [
      { club: "A", from: 2005, to: 2009 },
      { club: "B", from: 2015, to: 2020 },
      { club: "C", from: 2021, to: null },
    ];
    const map = new Map([
      ["A", 1],
      ["B", 2],
    ]);
    expect(rosterSeasons(clubs, map, 2026)).toEqual([
      { teamId: 2, season: 2019 },
      { teamId: 2, season: 2020 },
      { teamId: 1, season: 2008 },
      { teamId: 1, season: 2009 },
    ]);
  });
});

import { pickTeamByName } from "./match";

describe("pickProfile fallback on birth year", () => {
  const c = (id: number, first: string, last: string, birth: string): AfProfile => ({
    id,
    name: `${first[0]}. ${last}`,
    firstname: first,
    lastname: last,
    birth,
  });
  it("accepts the same year and exact full name when only one fits", () => {
    const cands = [
      c(1, "Gianluigi", "Buffon", "1978-01-28"),
      c(2, "Lorenzo", "Buffon", "1978-05-01"),
    ];
    expect(pickProfile(cands, { name: "Gianluigi Buffon", birth: "1978-01-21" })?.id).toBe(1);
  });
  it("refuses a different year or a partial name", () => {
    expect(
      pickProfile([c(1, "Gianluigi", "Buffon", "1979-01-28")], {
        name: "Gianluigi Buffon",
        birth: "1978-01-21",
      }),
    ).toBeNull();
    expect(
      pickProfile([c(1, "Gigi", "Buffon", "1978-01-28")], {
        name: "Gianluigi Buffon",
        birth: "1978-01-21",
      }),
    ).toBeNull();
  });
});

describe("pickTeamByName", () => {
  it("picks the one club with the same plain name", () => {
    const cands = [
      { id: 1, name: "Hammarby FF", national: false },
      { id: 2, name: "Hammarby IF", national: false },
    ];
    expect(pickTeamByName(cands, "Hammarby IF")).toBe(2);
  });
  it("refuses national teams and ties", () => {
    expect(pickTeamByName([{ id: 1, name: "Valur", national: true }], "Valur")).toBeNull();
    const two = [
      { id: 1, name: "Aurora", national: false },
      { id: 2, name: "Aurora", national: false },
    ];
    expect(pickTeamByName(two, "Aurora")).toBeNull();
  });
});

describe("appearanceSpans", () => {
  it("joins match days close together and splits on long gaps", () => {
    expect(
      appearanceSpans(["2014-09-01", "2014-08-18", "2014-09-20", "2015-01-20", "2015-01-20"]),
    ).toEqual([
      ["2014-08-18", "2014-09-20"],
      ["2015-01-20", "2015-01-20"],
    ]);
  });
});

describe("teamMoves", () => {
  const T = (date: string, type: string | null, inTeam: number, outTeam: number) => ({
    date,
    type,
    inTeam,
    outTeam,
  });
  it("ends a loan away on the next move back", () => {
    const moves = teamMoves(
      [
        T("2013-07-24", "Loan", 2, 1),
        T("2014-06-30", "Back from Loan", 1, 2),
        T("2014-07-05", "Loan", 3, 1),
        T("2015-07-01", "€ 8M", 3, 1),
        T("2012-01-03", "€ 1M", 1, 9),
        T("bad", "Free", 1, 2),
      ],
      1,
    );
    expect(moves).toEqual([
      { dir: "in", loan: false, date: "2012-01-03" },
      { dir: "out", loan: true, date: "2013-07-24", until: "2014-06-30" },
      { dir: "in", loan: false, date: "2014-06-30" },
      { dir: "out", loan: true, date: "2014-07-05" },
      { dir: "out", loan: false, date: "2015-07-01" },
    ]);
  });
  it("ends a loan here on the next move out", () => {
    expect(teamMoves([T("2018-08-08", "Loan", 1, 5), T("2019-06-30", "N/A", 5, 1)], 1)).toEqual([
      { dir: "in", loan: true, date: "2018-08-08", until: "2019-06-30" },
      { dir: "out", loan: false, date: "2019-06-30" },
    ]);
  });
});
