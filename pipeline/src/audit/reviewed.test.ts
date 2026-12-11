import { describe, expect, it } from "vitest";
import { pairKey } from "./pairs";
import { parseCsv, parseReviews, withReview } from "./reviewed";

const FILE = `player_a,player_b,club,year,teammates,confirmed,note
Q1,Q2,Q9,2008,Y,yes,"Both started, May 2008"
Q3,Q4,Q9,2009,n,yes,"Left ""early"""
Q5,Q6,Q9,2010,Y,no,verify benches
`;

describe("parseCsv", () => {
  it("handles quotes, doubled quotes and CRLF", () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\nx,y,z\r\n')).toEqual([
      ["a", "b,c", 'd "e"'],
      ["x", "y", "z"],
    ]);
  });
  it("keeps newlines inside quotes and skips blank lines", () => {
    expect(parseCsv('a,"b\nc"\n\n')).toEqual([["a", "b\nc"]]);
  });
});

describe("parseReviews", () => {
  const reviews = parseReviews(FILE);
  it("keys by pair in either order", () => {
    expect(reviews.get(pairKey("Q2", "Q1"))).toEqual({
      teammates: true,
      confirmed: true,
      note: "Both started, May 2008",
    });
  });
  it("reads lower-case verdicts and unconfirmed rows", () => {
    expect(reviews.get(pairKey("Q3", "Q4"))!.teammates).toBe(false);
    expect(reviews.get(pairKey("Q5", "Q6"))!.confirmed).toBe(false);
  });
  it("rejects bad verdicts, duplicates and missing columns", () => {
    expect(() =>
      parseReviews("player_a,player_b,teammates,confirmed,note\nQ1,Q2,maybe,yes,x"),
    ).toThrow(/bad verdict/);
    expect(() =>
      parseReviews("player_a,player_b,teammates,confirmed,note\nQ1,Q2,Y,yes,x\nQ2,Q1,N,yes,y"),
    ).toThrow(/duplicate/);
    expect(() => parseReviews("player_a,player_b\nQ1,Q2")).toThrow(/missing column/);
  });
});

describe("withReview", () => {
  const yes = { teammates: true, confirmed: true, note: "" };
  const no = { teammates: false, confirmed: true, note: "" };
  it("lets a confirmed review settle an unproven pair", () => {
    expect(withReview("unproven", yes)).toBe("proven");
    expect(withReview("unproven", no)).toBe("none");
  });
  it("keeps unconfirmed and unreviewed pairs unproven", () => {
    expect(withReview("unproven", { ...yes, confirmed: false })).toBe("unproven");
    expect(withReview("unproven", undefined)).toBe("unproven");
  });
  it("never overrides a result from dates", () => {
    expect(withReview("proven", no)).toBe("proven");
    expect(withReview("none", yes)).toBe("none");
  });
});
