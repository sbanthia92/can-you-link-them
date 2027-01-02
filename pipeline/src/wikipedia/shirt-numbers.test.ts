import { describe, expect, it } from "vitest";
import {
  isRanking,
  numbersFile,
  numbersOnPage,
  pageTitles,
  plainName,
  rightPage,
  squadNumbers,
} from "./shirt-numbers";

describe("season pages", () => {
  it("asks for the men's season page of the club", () => {
    expect(pageTitles("Chelsea", 2013)).toEqual(["2013–14 Chelsea F.C. season"]);
    expect(pageTitles("Werder Bremen", 2010)).toEqual(["2010–11 SV Werder Bremen season"]);
    expect(pageTitles("Hamburger SV", 2012)).toEqual(["2012–13 Hamburger SV season"]);
  });
  it("refuses a redirect to the club, another season or another team", () => {
    expect(rightPage("Real Madrid", 2014, "2014–15 Real Madrid CF season")).toBe(true);
    expect(rightPage("Real Madrid", 2014, "2014–15 Real Madrid Baloncesto season")).toBe(false);
    expect(rightPage("Real Madrid", 2014, "2015–16 Real Madrid CF season")).toBe(false);
    expect(rightPage("Lens", 2026, "RC Lens")).toBe(false);
  });
});

describe("numbersOnPage", () => {
  const no = (text: string, name: string) => [...(numbersOnPage(text).get(plainName(name)) ?? [])];
  it("reads squad templates", () => {
    const t = `==Squad==
{{fs player|no=10|nat=ARG|pos=FW|name=[[Lionel Messi]]}}
{{fs player|no=8|nat=ESP|pos=MF|name=[[Andrés Iniesta|Iniesta]] (captain)}}`;
    expect(no(t, "Lionel Messi")).toEqual([10]);
    expect(no(t, "Andres Iniesta")).toEqual([8]);
  });
  it("reads tables with a number column, styled cells and {{sortname}}", () => {
    const t = `==Players==
{| class="wikitable"
! No. !! Pos. !! Player !! Apps
|-
| 4 || DF || [[Sergio Ramos]] || 30
|-
| style="text-align:center" | 7
| FW
| {{sortname|Cristiano|Ronaldo}}
| 34
|}`;
    expect(no(t, "Sergio Ramos")).toEqual([4]);
    expect(no(t, "Cristiano Ronaldo")).toEqual([7]);
  });
  it("leaves out transfers and rankings", () => {
    const table = (rows: [number, string][]) =>
      `{| class="wikitable"\n! No. !! Player\n${rows.map(([n, p]) => `|-\n| ${n} || [[${p}]]`).join("\n")}\n|}`;
    expect(no(`==Transfers==\n${table([[9, "New Man"]])}`, "New Man")).toEqual([]);
    const top = table([
      [1, "Karim Benzema"],
      [2, "Gareth Bale"],
      [2, "Isco"],
    ]);
    expect(no(`==Goals==\n${top}`, "Karim Benzema")).toEqual([]);
    expect(isRanking([1, 2, 2, 4])).toBe(true);
    expect(isRanking([1, 4, 7, 10])).toBe(false);
  });
});

describe("squadNumbers", () => {
  it("keeps only numbers that are certain", () => {
    const page = new Map([
      ["a one", new Set([5])],
      ["b two", new Set([6, 16])],
      ["same name", new Set([9])],
    ]);
    const squad = [
      { id: "1", name: "Á One" },
      { id: "2", name: "B Two" },
      { id: "3", name: "Same Name" },
      { id: "4", name: "Same Name" },
      { id: "5", name: "Not Listed" },
    ];
    expect([...squadNumbers(squad, page)]).toEqual([["1", 5]]);
  });
});

describe("numbersFile", () => {
  it("joins seasons in a row, and never fills a gap", () => {
    const row = (season: number, no: number, club = "Roma") => ({ id: "Q1", club, season, no });
    const f = numbersFile([
      row(2012, 9),
      row(2011, 9),
      row(2014, 9),
      row(2015, 7),
      row(2016, 7, "Lyon"),
    ]);
    expect(f.clubs).toEqual(["Lyon", "Roma"]);
    expect(f.players.Q1).toEqual([
      ...[0, 2016, 2016, 7],
      ...[1, 2011, 2012, 9],
      ...[1, 2014, 2014, 9],
      ...[1, 2015, 2015, 7],
    ]);
  });
});
