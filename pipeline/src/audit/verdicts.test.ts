import { describe, expect, it } from "vitest";
import type { WikiStint } from "./pairs";
import { pairKey } from "./pairs";
import { buildPairTable, largestGroup, loansCover, verdict } from "./verdicts";

const s = (
  player: string,
  club: string,
  startYear: number,
  endYear: number | null,
  loan = false,
): WikiStint => ({
  player,
  clubQid: club,
  clubTitle: club,
  startYear,
  endYear,
  loan,
});
const unproven = () => "unproven" as const;

describe("loansCover", () => {
  const loans = [s("A", "X", 2005, 2006, true), s("A", "Y", 2007, 2007, true)];
  it("is true only when every shared year is inside a loan", () => {
    expect(loansCover(2005, 2007, loans, 2026)).toBe(true);
    expect(loansCover(2004, 2006, loans, 2026)).toBe(false);
    expect(loansCover(2006, 2008, loans, 2026)).toBe(false);
    expect(loansCover(2006, 2007, [], 2026)).toBe(false);
  });
});

describe("buildPairTable", () => {
  it("links a full shared season", () => {
    const t = buildPairTable([s("A", "C", 2004, 2009), s("B", "C", 2008, 2012)], 2026, unproven);
    expect(t.links.get(pairKey("A", "B"))).toEqual({ club: "C", from: 2008, to: 2009 });
    expect(verdict(t, "B", "A")).toBe("linked");
  });
  it("makes a full season unsure when a loan away covers it", () => {
    const stints = [
      s("A", "C", 2004, 2009),
      s("A", "L", 2008, 2009, true),
      s("B", "C", 2008, 2012),
    ];
    const t = buildPairTable(stints, 2026, unproven);
    expect(verdict(t, "A", "B")).toBe("unsure");
  });
  it("keeps the link when the loan covers only part of it", () => {
    const stints = [
      s("A", "C", 2004, 2010),
      s("A", "L", 2008, 2008, true),
      s("B", "C", 2007, 2012),
    ];
    expect(verdict(buildPairTable(stints, 2026, unproven), "A", "B")).toBe("linked");
  });
  it("counts a loan by the other player too", () => {
    const stints = [
      s("A", "C", 2004, 2009),
      s("B", "C", 2008, 2012),
      s("B", "L", 2008, 2009, true),
    ];
    expect(verdict(buildPairTable(stints, 2026, unproven), "A", "B")).toBe("unsure");
  });
  it("does not let a loan at the same club block the pair", () => {
    const stints = [s("A", "C", 2008, 2009, true), s("B", "C", 2007, 2012)];
    expect(verdict(buildPairTable(stints, 2026, unproven), "A", "B")).toBe("linked");
  });
  it("uses the touch decision for one shared year", () => {
    const stints = [s("A", "C", 2004, 2008), s("B", "C", 2008, 2012)];
    expect(
      verdict(
        buildPairTable(stints, 2026, () => "proven"),
        "A",
        "B",
      ),
    ).toBe("linked");
    expect(
      verdict(
        buildPairTable(stints, 2026, () => "none"),
        "A",
        "B",
      ),
    ).toBe("not linked");
    expect(verdict(buildPairTable(stints, 2026, unproven), "A", "B")).toBe("unsure");
  });
  it("prefers a link at another club over unsure", () => {
    const stints = [
      s("A", "C", 2004, 2008),
      s("B", "C", 2008, 2012),
      s("A", "D", 2014, 2018),
      s("B", "D", 2015, 2017),
    ];
    expect(verdict(buildPairTable(stints, 2026, unproven), "A", "B")).toBe("linked");
  });
  it("says not linked when no year is shared", () => {
    const t = buildPairTable([s("A", "C", 2001, 2003), s("B", "C", 2005, 2007)], 2026, unproven);
    expect(verdict(t, "A", "B")).toBe("not linked");
  });
});

describe("largestGroup", () => {
  it("finds the biggest connected group", () => {
    const g = largestGroup(
      ["A", "B", "C", "D", "E"],
      [pairKey("A", "B"), pairKey("B", "C"), pairKey("D", "E")],
    );
    expect([...g].sort()).toEqual(["A", "B", "C"]);
  });
  it("ignores links to unknown players", () => {
    expect(largestGroup(["A"], [pairKey("A", "Z")]).size).toBe(1);
  });
});
