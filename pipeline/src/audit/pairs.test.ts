import { describe, expect, it } from "vitest";
import { DAY, overlap } from "../spike/dates";
import type { AuditPage } from "./fetch/fetch";
import type { WikiStint } from "./pairs";
import { classifyPairs, pairKey, pairKind, stintSpan, wikiStints } from "./pairs";

const s = (
  player: string,
  startYear: number,
  endYear: number | null,
  clubQid = "Q1",
): WikiStint => ({
  player,
  clubQid,
  clubTitle: "Club",
  startYear,
  endYear,
  loan: false,
});

describe("wikiStints", () => {
  it("drops youth, unlinked and undated rows", () => {
    const page: AuditPage = {
      player: "P1",
      title: "P",
      months: [],
      rows: [
        { years: "2004–2008", clubTitle: "Club", clubText: "Club", loan: false, clubQid: "Q1" },
        { years: "2002–2004", clubTitle: "Club B", clubText: "Club B", loan: false, clubQid: "Q2" },
        { years: "2009–", clubTitle: null, clubText: "X", loan: false, clubQid: null },
        { years: "", clubTitle: "Y", clubText: "Y", loan: false, clubQid: "Q3" },
      ],
    };
    expect(wikiStints([page])).toEqual([s("P1", 2004, 2008)]);
  });
});

describe("pairKind", () => {
  it("full when they share a year boundary", () => {
    expect(pairKind(s("A", 2004, 2009), s("B", 2008, 2012), 2026)).toBe("full");
  });
  it("touch when they share only one calendar year", () => {
    expect(pairKind(s("A", 2004, 2008), s("B", 2008, 2012), 2026)).toBe("touch");
  });
  it("none when no year is shared", () => {
    expect(pairKind(s("A", 2004, 2007), s("B", 2008, 2012), 2026)).toBe("none");
  });
  it("treats a current stint as running to now", () => {
    expect(pairKind(s("A", 2020, null), s("B", 2024, null), 2026)).toBe("full");
  });
});

describe("classifyPairs", () => {
  it("keeps the best kind per pair and touches only for touch pairs", () => {
    const { kinds, touches } = classifyPairs(
      [
        s("A", 2004, 2008),
        s("B", 2008, 2012),
        s("A", 2010, 2014, "Q2"),
        s("B", 2012, 2015, "Q2"),
        s("C", 2008, 2009),
      ],
      2026,
    );
    expect(kinds.get(pairKey("A", "B"))).toBe("full");
    expect(touches.has(pairKey("A", "B"))).toBe(false);
    expect(kinds.get(pairKey("A", "C"))).toBe("touch");
    expect(touches.get(pairKey("A", "C"))![0]!.year).toBe(2008);
    expect(kinds.get(pairKey("B", "C"))).toBe("full");
  });
  it("ignores a player's own stints", () => {
    expect(classifyPairs([s("A", 2004, 2008), s("A", 2010, 2012)], 2026).kinds.size).toBe(0);
  });
});

describe("stintSpan", () => {
  it("narrows ends with known dates", () => {
    const a = stintSpan(s("A", 2004, 2008), 2026, undefined, {
      date: "2008-08-31",
      precision: DAY,
    });
    const b = stintSpan(s("B", 2008, 2012), 2026, { date: "2008-07-01", precision: DAY });
    expect(overlap(a, b)).toBe("certain");
    expect(overlap(stintSpan(s("A", 2004, 2008), 2026), stintSpan(s("B", 2008, 2012), 2026))).toBe(
      "possible",
    );
  });
});
