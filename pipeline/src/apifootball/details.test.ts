import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { RightDetails } from "./details";
import {
  DetailsCollector,
  correctDetails,
  wikidataPosition,
  withFallback,
  fillDetails,
} from "./details";

const stat = (position: string, appearences: number) => ({
  team: { id: 1 },
  games: { appearences, position },
});

describe("DetailsCollector", () => {
  it("keeps the latest nationality", () => {
    const d = new DetailsCollector();
    d.add(7, 2015, "Wales");
    d.add(7, 2012, "England");
    expect(d.get(7).nationality).toBe("Wales");
  });
  it("picks the position with the most appearances, Attacker shown as Forward", () => {
    const d = new DetailsCollector();
    d.add(7, 2015, null, [stat("Midfielder", 10)]);
    d.add(7, 2016, null, [stat("Attacker", 25), stat("Midfielder", 3)]);
    expect(d.get(7)).toEqual({ position: "Forward" });
  });
  it("ignores unknown positions and unknown players", () => {
    const d = new DetailsCollector();
    d.add(7, 2015, "Spain", [stat("Coach", 30)]);
    expect(d.get(7)).toEqual({ nationality: "Spain" });
    expect(d.get(8)).toEqual({});
    expect(d.get(undefined)).toEqual({});
  });
});

describe("wikidataPosition", () => {
  it("maps Wikidata words to the four positions", () => {
    expect(wikidataPosition("forward")).toBe("Forward");
    expect(wikidataPosition("centre-forward")).toBe("Forward");
    expect(wikidataPosition("left winger")).toBe("Forward");
    expect(wikidataPosition("centre-back")).toBe("Defender");
    expect(wikidataPosition("full-back")).toBe("Defender");
    expect(wikidataPosition("defensive midfielder")).toBe("Midfielder");
    expect(wikidataPosition("wing half")).toBe("Midfielder");
    expect(wikidataPosition("goalkeeper")).toBe("Goalkeeper");
    expect(wikidataPosition("point guard")).toBeUndefined();
    expect(wikidataPosition(null)).toBeUndefined();
  });
});

describe("withFallback", () => {
  it("keeps API-Football's position, else uses Wikidata's", () => {
    expect(withFallback({ position: "Midfielder" }, "forward")).toEqual({ position: "Midfielder" });
    expect(withFallback({ nationality: "Portugal" }, "forward")).toEqual({
      nationality: "Portugal",
      position: "Forward",
    });
    expect(withFallback({}, null)).toEqual({});
  });
});

describe("correctDetails", () => {
  const players = [
    { id: "Q1", name: "Yan Diomandi", nationality: "Côte d'Ivoire", position: "Forward" },
    { id: "Q2", name: "Elliot Anderson", nationality: "Scotland", position: "Midfielder" },
    { id: "Q3", name: "Ivan Rakitić", nationality: "Croatia" },
  ];
  it("changes only the listed details and players, and keeps the order", () => {
    expect(
      correctDetails(players, [
        { id: "Q2", name: "Elliot Anderson", nationality: "England" },
        { id: "Q1", name: "Yan Diomande" },
        { id: "Q9", name: "Not In The Game" },
      ]),
    ).toEqual([
      { id: "Q1", name: "Yan Diomande", nationality: "Côte d'Ivoire", position: "Forward" },
      { id: "Q2", name: "Elliot Anderson", nationality: "England", position: "Midfielder" },
      { id: "Q3", name: "Ivan Rakitić", nationality: "Croatia" },
    ]);
  });
  it("raw/right-details.json lists each player once, with a name", () => {
    const url = new URL("../../raw/right-details.json", import.meta.url);
    const right = JSON.parse(readFileSync(url, "utf8")) as RightDetails[];
    expect(new Set(right.map((r) => r.id)).size).toBe(right.length);
    for (const r of right) {
      expect(r.id).toMatch(/^Q\d+$/);
      expect(r.name).toBeTruthy();
    }
  });
});

describe("fillDetails", () => {
  const missing = [
    { id: "Q1", name: "Diego Laxalt", nationality: "Uruguay", position: "Midfielder" },
    { id: "Q2", name: "Danny Rose" },
  ];
  it("gives a player the API lacks their name, nationality and position", () => {
    expect(fillDetails([{ id: "Q1", name: "Diego Walter" }], missing, new Map())).toEqual([
      missing[0],
    ]);
  });
  it("leaves players the API has, and everyone else, as they are", () => {
    const players = [
      { id: "Q1", name: "Diego Laxalt", nationality: "Italy" },
      { id: "Q3", name: "Someone Else" },
    ];
    expect(fillDetails(players, missing, new Map([["Q1", 7]]))).toEqual(players);
  });
});
