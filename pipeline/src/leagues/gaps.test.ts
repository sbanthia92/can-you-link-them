import { describe, expect, it } from "vitest";
import { TURKEY_2010, findClubs, plain } from "./gaps";

describe("gaps", () => {
  it("has the 18 clubs of 2010-11", () => {
    expect(TURKEY_2010).toHaveLength(18);
  });
  it("makes Turkish names plain", () => {
    expect(["Beşiktaş", "Kasımpaşa", "İstanbul BB "].map(plain)).toEqual([
      "besiktas",
      "kasimpasa",
      "istanbul bb",
    ]);
  });
  it("finds the first team only", () => {
    const teams = ["Fenerbahçe", "Fenerbahçe U19", "Fenerbahçe W", "Benfica B", "Benfica"].map(
      (name) => ({ name }),
    );
    expect(findClubs(teams, ["fenerbahce"])).toEqual([{ name: "Fenerbahçe" }]);
    expect(findClubs(teams, ["benfica"])).toEqual([{ name: "Benfica" }]);
  });
});
