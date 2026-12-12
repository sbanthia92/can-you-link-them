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

describe("parseYears", () => {
  it("reads common forms", () => {
    expect(parseYears("1999–2001")).toEqual([1999, 2001]);
    expect(parseYears("2022–")).toEqual([2022, null]);
    expect(parseYears("2012")).toEqual([2012, 2012]);
    expect(parseYears("2001–02")).toEqual([2001, 2002]);
  });
  it("reads HTML dashes, minus signs and hyphens", () => {
    expect(parseYears("1995&ndash;1996")).toEqual([1995, 1996]);
    expect(parseYears("2011−2024")).toEqual([2011, 2024]);
    expect(parseYears("2003-2005")).toEqual([2003, 2005]);
    expect(parseYears("2024&ndash;")).toEqual([2024, null]);
  });
  it("ignores comments", () => {
    expect(parseYears("2004–2006<!-- DO NOT REMOVE LOAN -->")).toEqual([2004, 2006]);
  });
  it("returns null for unknown or bad years", () => {
    expect(parseYears("2005–????")).toBeNull();
    expect(parseYears("????–1992")).toBeNull();
    expect(parseYears("1975–?")).toBeNull();
    expect(parseYears("")).toBeNull();
    expect(parseYears("2010–2008")).toBeNull();
  });
});
