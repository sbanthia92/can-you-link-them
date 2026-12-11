import { describe, expect, it } from "vitest";
import {
  firstLinkTarget,
  isFootballBio,
  monthMentions,
  parseSeniorRows,
  parseYears,
} from "./parse";

describe("audit parsing", () => {
  it("reads infobox rows with link targets and loans", () => {
    const text = `{{Infobox football biography
| years1 = 2001–2004 | clubs1 = [[AFC Ajax|Ajax]]
| years2 = 1999–2000
| clubs2 = → [[Reggina 1914|Reggina]] (loan)
}}`;
    expect(parseSeniorRows(text)).toEqual([
      { years: "2001–2004", clubTitle: "AFC Ajax", clubText: "Ajax", loan: false },
      { years: "1999–2000", clubTitle: "Reggina 1914", clubText: "Reggina", loan: true },
    ]);
    expect(firstLinkTarget("no link")).toBeNull();
  });

  it("parses year ranges", () => {
    expect(parseYears("1999–2001")).toEqual([1999, 2001]);
    expect(parseYears("2022–")).toEqual([2022, null]);
    expect(parseYears("2012")).toEqual([2012, 2012]);
    expect(parseYears("")).toBeNull();
  });

  it("finds month mentions next to club links", () => {
    const text = `{{Infobox}}\n'''Zlatan''' is a player. In July 2001, he joined [[AFC Ajax|Ajax]]<ref>x</ref>. He left [[Malmö FF]] on 31 August 2001.`;
    const m = monthMentions(text);
    expect(m).toContainEqual({ clubTitle: "AFC Ajax", month: 7, year: 2001, verb: "join" });
    expect(m).toContainEqual({ clubTitle: "Malmö FF", month: 8, year: 2001, verb: "leave" });
    expect(monthMentions(text, new Set(["Malmö FF"]))).toHaveLength(1);
  });
});

describe("isFootballBio", () => {
  it("accepts football biographies only", () => {
    expect(isFootballBio("{{Infobox football biography\n| name = X")).toBe(true);
    expect(isFootballBio("{{ infobox Football biography | name = X")).toBe(true);
    expect(isFootballBio("{{Infobox officeholder\n| name = Y")).toBe(false);
    expect(isFootballBio("")).toBe(false);
  });
});
