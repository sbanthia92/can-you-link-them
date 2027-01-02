import { describe, expect, it } from "vitest";
import type { MatchRow } from "./from-matches";
import { statsFromMatches } from "./from-matches";
import { appearances, clubsInTable, firstSeason, minClubs } from "./season";

const p = (id: number, minutes: number | null, position = "D") => ({
  player: { id },
  statistics: [{ games: { minutes, position } }],
});
const match = (name: string, players: ReturnType<typeof p>[]): MatchRow => ({
  league: { id: name === "Primeira Liga" ? 94 : 667, name, season: 2023 },
  players: [
    { team: { id: 1 }, players },
    { team: { id: 2 }, players: [p(99, 90)] },
  ],
});

describe("statsFromMatches", () => {
  const stats = statsFromMatches(
    [
      match("Primeira Liga", [p(7, 90), p(8, null), p(9, 0)]),
      match("Primeira Liga", [p(7, 1), p(10, 12, "F")]),
      match("Friendlies Clubs", [p(11, 90)]),
      { league: { id: 94, name: "Primeira Liga", season: 2023 } },
    ],
    1,
    2023,
  );
  it("counts only this club's players who got on the pitch", () => {
    expect([...stats.keys()]).toEqual([7, 10, 11]);
    expect(stats.get(10)![0]!.games?.position).toBe("Attacker");
  });
  it("feeds the normal appearance rule, which drops friendlies", () => {
    expect([7, 10, 11].map((id) => appearances(stats.get(id), 1, 2023))).toEqual([2, 1, 0]);
  });
});

describe("clubsInTable", () => {
  const table = (n: number, from: number) =>
    Array.from({ length: n }, (_, i) => ({ team: { id: from + i } }));
  it("takes the main table and leaves play-off clubs out", () => {
    const clubs = clubsInTable([{ league: { standings: [table(4, 100), table(18, 1)] } }]);
    expect([clubs?.size, clubs?.has(1), clubs?.has(100)]).toEqual([18, true, false]);
  });
  it("is null without a full table", () => {
    expect(clubsInTable([])).toBeNull();
    expect(clubsInTable([{ league: { standings: [table(4, 1)] } }])).toBeNull();
  });
  it("takes Scotland's 12-club table", () => {
    const rows = [{ league: { standings: [table(12, 1)] } }];
    expect(clubsInTable(rows, minClubs("179"))?.size).toBe(12);
    expect(clubsInTable(rows, minClubs("144"))).toBeNull();
  });
});

describe("firstSeason", () => {
  it("starts Turkey in 2011-12 and the others in 2010-11", () => {
    expect(["203", "94", "39"].map(firstSeason)).toEqual([2011, 2010, 2010]);
  });
});
