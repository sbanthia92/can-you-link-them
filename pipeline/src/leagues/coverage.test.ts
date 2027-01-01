import { describe, expect, it } from "vitest";
import type { PlayerRow } from "./coverage";
import {
  LATER_LEAGUES,
  NEW_LEAGUES,
  checkClubSeason,
  leagueAnswer,
  leagueReport,
  middle,
  seasonLabel,
} from "./coverage";

const row = (n: number, lineups = n, league = 88, team = 1): PlayerRow => ({
  statistics: [
    {
      team: { id: team },
      league: { id: league, season: 2012 },
      games: { appearences: n, lineups },
    },
  ],
});
const rows = (count: number, r: PlayerRow) => Array.from({ length: count }, () => r);
const check = (r: PlayerRow[]) => checkClubSeason("PSV", 1, 88, 2012, r);

describe("checkClubSeason", () => {
  it("accepts a full list and counts the league games covered", () => {
    expect(check(rows(22, row(17)))).toMatchObject({ played: 22, games: 34, status: "ok" });
  });
  it("tells the kinds of hole apart", () => {
    expect(check([]).status).toBe("no list");
    expect(check(rows(25, row(0))).status).toBe("no appearances");
    expect(check(rows(17, row(5))).status).toBe("short list");
    expect(check(rows(18, row(5))).status).toBe("ok");
  });
  it("counts cup games as played, but not as league games", () => {
    expect(check(rows(20, row(3, 3, 90)))).toMatchObject({ played: 20, games: 0 });
  });
  it("ignores friendlies and other clubs", () => {
    expect(check([row(3, 3, 667), row(3, 3, 88, 2)])).toMatchObject({ listed: 2, played: 0 });
  });
});

describe("report", () => {
  it("lists each season and every hole", () => {
    const md = leagueReport(NEW_LEAGUES[1]!, [2011, 2012], [check(rows(22, row(17))), check([])]);
    expect(md).toContain("| 2011-12 | 0 of 18 | 0 | 0 | 0 of 34 |");
    expect(md).toContain("| 2012-13 | 2 of 18 | 1 | 11 | 17 of 34 |");
    expect(md).toContain("- PSV 2012-13: no list (0 listed, 0 played)");
  });
  it("knows Portugal grew from 16 to 18 clubs in 2014-15", () => {
    expect([2013, 2014].map(NEW_LEAGUES[0]!.clubs)).toEqual([16, 18]);
  });
  it("knows Turkey's club count changed", () => {
    expect([2010, 2020, 2022, 2025].map(NEW_LEAGUES[2]!.clubs)).toEqual([18, 21, 19, 18]);
  });
  it("knows Belgium had 18 clubs for three seasons", () => {
    expect([2019, 2020, 2022, 2023].map(LATER_LEAGUES[0]!.clubs)).toEqual([16, 18, 18, 16]);
  });
  it("answers yes, not all or no", () => {
    const two = { ...NEW_LEAGUES[1]!, clubs: () => 1 };
    const full = check(rows(22, row(17)));
    const say = (c: (typeof full)[]) => leagueAnswer(two, [2011, 2012], c);
    expect(say([{ ...full, season: 2011 }, full])).toBe(
      "- **Netherlands: yes**, every club from 2011-12 on.",
    );
    expect(say([full])).toBe(
      "- **Netherlands: not all.** Seasons with gaps: 2011-12. Every club is there from 2012-13 on.",
    );
    expect(say([{ ...full, season: 2011 }, check([])])).toBe(
      "- **Netherlands: not all.** Seasons with gaps: 2012-13.",
    );
    expect(say([])).toContain("no**");
  });
  it("has small helpers", () => {
    expect(seasonLabel(2010)).toBe("2010-11");
    expect([middle([]), middle([3, 1, 2]), middle([1, 2])]).toEqual([0, 2, 1.5]);
  });
});
