import { describe, expect, it } from "vitest";
import { DetailsCollector } from "./details";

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
