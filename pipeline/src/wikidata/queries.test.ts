import { describe, expect, it } from "vitest";
import { playerDetailsQuery, playersQuery, stintsQuery, teamsQuery } from "./queries";

describe("queries", () => {
  it("players query filters male footballers by sitelinks and birth years", () => {
    const q = playersQuery(1990, 1992, 5);
    expect(q).toContain("wdt:P106 wd:Q937857");
    expect(q).toContain("wdt:P21 wd:Q6581097");
    expect(q).toContain("?n >= 5");
    expect(q).toContain('"1990-01-01T00:00:00Z"');
    expect(q).toContain('"1992-01-01T00:00:00Z"');
  });

  it("stints query keeps date precision and loan info", () => {
    const q = stintsQuery(["Q1", "Q2"]);
    expect(q).toContain("VALUES ?p { wd:Q1 wd:Q2 }");
    expect(q).toContain("p:P54");
    expect(q).toContain("wikibase:timePrecision ?startP");
    expect(q).toContain("wikibase:timePrecision ?endP");
    expect(q).toContain("pq:P1642");
  });

  it("details and teams queries take a batch of ids", () => {
    expect(playerDetailsQuery(["Q5"])).toContain("VALUES ?p { wd:Q5 }");
    const t = teamsQuery(["Q9"]);
    expect(t).toContain("VALUES ?team { wd:Q9 }");
    expect(t).toContain("wdt:P1366");
    expect(t).toContain("GROUP BY ?team");
  });
});

describe("playerDetailsQuery", () => {
  it("falls back to the multilingual label when there is no English one", () => {
    const q = playerDetailsQuery(["Q1"]);
    expect(q).toContain('LANG(?en) = "en"');
    expect(q).toContain('LANG(?mul) = "mul"');
    expect(q).toContain("COALESCE(?en, ?mul)");
  });
});
