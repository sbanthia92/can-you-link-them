import { describe, expect, it } from "vitest";
import { DAY } from "../spike/dates";
import type { SeasonPage } from "./fetch/seasons";
import type { WikiStint } from "./pairs";
import { pairKey } from "./pairs";
import { touchDecider, transfersByPlayerClub } from "./touch";

const d = (date: string) => ({ date, precision: DAY });
const seasons: SeasonPage[] = [
  {
    title: "2008–09 C season",
    clubQid: "C",
    found: true,
    rows: [
      { player: "A", dir: "out", loan: false, date: d("2008-08-31") },
      { player: "B", dir: "in", loan: false, date: d("2008-07-01") },
      { player: "B", dir: "in", loan: false, date: d("2008-07-01") },
      { player: "X", dir: "in", loan: false, date: null },
    ],
  },
];
const s = (
  player: string,
  startYear: number,
  endYear: number | null,
  club = "C",
  loan = false,
): WikiStint => ({ player, clubQid: club, clubTitle: club, startYear, endYear, loan });

describe("transfersByPlayerClub", () => {
  it("groups dated rows by player and club, without duplicates", () => {
    const t = transfersByPlayerClub(seasons);
    expect(t.get("A|C")).toEqual({ in: [], out: [d("2008-08-31")] });
    expect(t.get("B|C")).toEqual({ in: [d("2008-07-01")], out: [] });
    expect(t.has("X|C")).toBe(false);
  });
});

describe("touchDecider", () => {
  const pair = { a: s("A", 2004, 2008), b: s("B", 2008, 2012), year: 2008 };
  it("proves from dates", () => {
    const decide = touchDecider([pair.a, pair.b], seasons, new Map(), 2026);
    expect(decide(pairKey("A", "B"), [pair])).toBe("proven");
  });
  it("blocks proof when a player was on loan elsewhere that year", () => {
    const stints = [pair.a, pair.b, s("A", 2008, 2008, "L", true)];
    expect(touchDecider(stints, seasons, new Map(), 2026)(pairKey("A", "B"), [pair])).toBe(
      "unproven",
    );
  });
  it("falls back to a confirmed review", () => {
    const reviews = new Map([[pairKey("A", "B"), { teammates: false, confirmed: true, note: "" }]]);
    expect(touchDecider([pair.a, pair.b], [], reviews, 2026)(pairKey("A", "B"), [pair])).toBe(
      "none",
    );
  });
});
