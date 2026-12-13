import { describe, expect, it } from "vitest";
import { DAY, MONTH } from "../spike/dates";
import type { PackPlayer } from "../audit/club-pairs";
import type { AiFact } from "./dates";
import { checkFacts, cleanWikitext, factDate, factsToRows, quoteOnPage } from "./dates";

const P: PackPlayer = {
  id: "P",
  name: "P",
  clubs: [
    { club: "C", name: "Chelsea", from: 2012, to: 2015, loan: false },
    { club: "Z", name: "Zulte", from: 2012, to: 2014, loan: true },
  ],
};
const TEXT =
  "On 24 July 2012, Hazard signed for Chelsea. On 31 August 2012, he joined Zulte Waregem on loan until 30 June 2014. He made his debut on 3 September 2012.";

describe("cleanWikitext", () => {
  it("drops templates, refs and tables, keeps link text, and stops at international career", () => {
    const wiki =
      "{{Infobox|a={{b}}}}'''P''' joined [[Chelsea F.C.|Chelsea]] in [[2012]].<ref>x</ref>\n{|\n|a\n|}\n==International career==\nCaps.";
    expect(cleanWikitext(wiki)).toBe("P joined Chelsea in 2012.");
  });
});

describe("quoteOnPage and factDate", () => {
  it("needs a real quote of at least 12 characters, ignoring case and spacing", () => {
    expect(quoteOnPage("on 24  july 2012, hazard signed", TEXT)).toBe(true);
    expect(quoteOnPage("signed for Arsenal", TEXT)).toBe(false);
    expect(quoteOnPage("Hazard", TEXT)).toBe(false);
  });
  it("reads day and month dates only", () => {
    expect(factDate("2012-07-24")).toEqual({ date: "2012-07-24", precision: DAY });
    expect(factDate("2012-07")).toEqual({ date: "2012-07-01", precision: MONTH });
    expect(factDate("2012")).toBeNull();
  });
});

describe("checkFacts", () => {
  const f = (spell: number, kind: AiFact["kind"], date: string, quote: string): AiFact => ({
    spell,
    kind,
    date,
    quote,
  });
  it("keeps facts with a real quote holding the year, inside the spell's years", () => {
    const facts = [
      f(0, "joined", "2012-07-24", "On 24 July 2012, Hazard signed for Chelsea"),
      f(0, "joined", "2012-07-24", "Hazard signed for Chelsea"), // no year in quote
      f(0, "left", "2019-07-01", "On 24 July 2012, Hazard signed for Chelsea"), // outside spell
      f(0, "loan_start", "2012-08-31", "On 31 August 2012, he joined Zulte"), // not a loan spell
      f(5, "joined", "2012-07-24", "On 24 July 2012, Hazard signed"), // no such spell
      f(1, "loan_end", "2014-06-30", "loan until 30 June 2014"),
      f(1, "loan_end", "2014-06-30", "loan until 30 June 2015"), // not on the page
    ];
    expect(checkFacts(facts, P, TEXT, 2026).map((x) => x.kind)).toEqual(["joined", "loan_end"]);
  });
});

describe("factsToRows", () => {
  it("makes join and leave rows, a parent loan away, and sure debut days", () => {
    const facts: AiFact[] = [
      { spell: 0, kind: "joined", date: "2012-07-24", quote: "" },
      { spell: 0, kind: "first_team_debut", date: "2014-08-18", quote: "" },
      { spell: 1, kind: "loan_start", date: "2012-08-31", quote: "" },
      { spell: 1, kind: "loan_end", date: "2014-06", quote: "" },
    ];
    const { rows, played } = factsToRows(facts, P, 2026);
    expect(played).toEqual([["P", "C", "2014-08-18"]]);
    expect(rows).toContainEqual([
      "C",
      { player: "P", dir: "in", loan: false, date: { date: "2012-07-24", precision: DAY } },
    ]);
    expect(rows).toContainEqual([
      "Z",
      { player: "P", dir: "in", loan: true, date: { date: "2012-08-31", precision: DAY } },
    ]);
    expect(rows).toContainEqual([
      "C",
      {
        player: "P",
        dir: "out",
        loan: true,
        date: { date: "2012-08-31", precision: DAY },
        until: { date: "2014-06-01", precision: MONTH },
      },
    ]);
  });
});
