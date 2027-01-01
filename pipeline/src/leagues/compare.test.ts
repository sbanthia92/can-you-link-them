import { describe, expect, it } from "vitest";
import { compare, competitions, playedInMatches, samePerson } from "./compare";

describe("compare", () => {
  const f = (name: string, born = "1980-01-01") => ({ name, born });
  const a = (name: string, born: string | null, played = true) => ({ name, born, played });
  it("matches on birth date or last name", () => {
    expect(samePerson(f("Alex", "1990-01-01"), a("A. Souza", "1990-01-01"))).toBe(true);
    expect(samePerson(f("Hrvoje Čale"), a("H. Cale", "1985-03-04"))).toBe(true);
    expect(samePerson(f("Alex", "1990-01-01"), a("Ali", "1990-01-02"))).toBe(false);
  });
  it("sorts players into played, unused and missing", () => {
    expect(
      compare([f("A One"), f("B Two"), f("C Three")], [a("One", null), a("Two", null, false)]),
    ).toEqual({ played: ["A One"], unused: ["B Two"], missing: ["C Three"] });
  });
});

describe("API lines and matches", () => {
  it("counts players per competition, without friendlies", () => {
    const st = (id: number, name: string, n: number, team = 1) => ({
      team: { id: team },
      league: { id, name },
      games: { appearences: n },
    });
    const rows = [
      { statistics: [st(206, "Cup", 2), st(667, "Friendlies", 3)] },
      { statistics: [st(206, "Cup", 1), st(203, "League", 0), st(203, "League", 4, 2)] },
    ];
    expect([...competitions(rows, 1)]).toEqual([["Cup [206]", 2]]);
  });
  it("counts who got minutes, by match", () => {
    const p = (id: number, minutes: number | null) => ({
      player: { id, name: `P${id}` },
      statistics: [{ games: { minutes } }],
    });
    const eleven = Array.from({ length: 11 }, (_, i) => p(i, 90));
    const match = (name: string, players: ReturnType<typeof p>[]) => ({
      league: { name },
      players: [
        { team: { id: 1 }, players },
        { team: { id: 2 }, players: [p(99, 90)] },
      ],
    });
    const r = playedInMatches(
      [
        match("Liga", [...eleven, p(20, null)]),
        match("Friendlies", [p(50, 90)]),
        { league: { name: "Cup" } },
      ],
      1,
    );
    expect(r).toMatchObject({ matches: 2, withPlayers: 1 });
    expect(r.names).toHaveLength(11);
  });
});
