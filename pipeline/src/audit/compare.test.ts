import { describe, expect, it } from "vitest";
import type { RawStint, RawTeam } from "../wikidata/raw";
import { compareClubs, isYouthName } from "./compare";

const team = (id: string, name: string, extra: Partial<RawTeam> = {}): [string, RawTeam] => [
  id,
  {
    id,
    name,
    sitelinks: 10,
    types: [],
    leagues: [],
    countries: [],
    partOf: [],
    replaces: [],
    replacedBy: [],
    ...extra,
  },
];
const teams = new Map([
  team("Q1", "Flamengo"),
  team("Q2", "Inter Milan"),
  team("Q3", "AC Milan"),
  team("Q4", "Childhood FC"),
  team("Q5", "Real Madrid"),
  team("Q6", "Brazil national team", { types: ["Q6979593"] }),
  team("Q7", "Old Name FC", { replacedBy: ["Q8"] }),
]);
const stint = (team: string, start: string, end: string | null, p = 9): RawStint => ({
  player: "P",
  team,
  start,
  startPrecision: p,
  end,
  endPrecision: end ? p : null,
  acquisition: null,
});

describe("compareClubs", () => {
  it("finds wrong, childhood, missing and year issues; ignores national teams", () => {
    const stints = [
      stint("Q4", "1990-01-01", "1995-01-01"),
      stint("Q1", "2000-01-01", "2003-01-01"),
      stint("Q2", "2003-01-01", "2009-01-01"),
      stint("Q6", "2002-01-01", "2016-01-01"),
      stint("Q7", "2012-01-01", "2014-01-01"),
    ];
    const rows = [
      { years: "2001–2003", clubText: "Flamengo", clubQid: "Q1", loan: false },
      { years: "2003–2009", clubText: "AC Milan", clubQid: "Q3", loan: false },
      { years: "2009–2013", clubText: "Real Madrid", clubQid: "Q5", loan: false },
      { years: "2012–2014", clubText: "New Name FC", clubQid: "Q8", loan: false },
    ];
    const months = [{ clubQid: "Q1", month: 7, year: 2001, verb: "join" }];
    const kinds = compareClubs(stints, rows, months, teams, 1982)
      .map((f) => f.kind)
      .sort();
    expect(kinds).toEqual(["childhood", "missing", "startMonth", "startYear", "wrong"]);
  });

  it("reports nothing for a clean record", () => {
    const stints = [stint("Q5", "2009-07-01", "2013-07-01", 11)];
    const rows = [{ years: "2009–2013", clubText: "Real Madrid", clubQid: "Q5", loan: false }];
    expect(compareClubs(stints, rows, [], teams, 1982)).toEqual([]);
  });
});

describe("isYouthName", () => {
  it("flags youth and B sides", () => {
    for (const n of [
      "Barcelona B",
      "Jong Ajax",
      "Real Madrid Castilla",
      "Bayern Munich II",
      "Manchester United reserves",
      "Pachuca Juniors",
    ]) {
      expect(isYouthName(n)).toBe(true);
    }
  });
  it("keeps senior clubs with youth-like names", () => {
    for (const n of [
      "Boca Juniors",
      "Argentinos Juniors",
      "Atlético Junior",
      "Chacarita Juniors",
      "Barcelona",
    ]) {
      expect(isYouthName(n)).toBe(false);
    }
  });
});
