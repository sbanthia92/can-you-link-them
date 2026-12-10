import { describe, expect, it } from "vitest";
import { DAY, YEAR, dateRange } from "./dates";
import type { SpikeStint } from "./graph";
import { bfs, buildGraph } from "./graph";

const stint = (player: string, team: string, s: string, e: string, p = DAY): SpikeStint => {
  const a = dateRange(s, p)!;
  const b = dateRange(e, p)!;
  return { player, team, startLo: a[0], startHi: a[1], endLo: b[0], endHi: b[1], precision: p };
};

const stints = [
  stint("A", "T1", "2000-07-01", "2004-06-30"),
  stint("B", "T1", "2003-07-01", "2008-06-30"),
  stint("B", "T2", "2008-07-01", "2012-06-30"),
  stint("C", "T2", "2010-07-01", "2015-06-30"),
  stint("D", "T1", "2003-01-01", "2006-01-01", YEAR), // unsure only under "day"
  stint("D", "T3", "2001-01-01", "2002-01-01"),
  stint("E", "T3", "2001-06-01", "2002-06-01"),
];

describe("graph", () => {
  it("links overlapping stints at the same team", () => {
    const g = buildGraph(stints, "day");
    expect(
      g
        .get("A")!
        .map((e) => e.to)
        .sort(),
    ).toEqual(["B", "D"]);
    expect(g.get("A")!.find((e) => e.to === "D")!.sure).toBe(false);
    expect(g.get("B")!.find((e) => e.to === "C")).toMatchObject({
      team: "T2",
      years: [2010, 2012],
      sure: true,
    });
  });

  it("BFS finds the shortest sure path", () => {
    const g = buildGraph(stints, "day");
    expect(bfs(g, "A", "C")).toEqual(["A", "B", "C"]);
    expect(bfs(g, "A", "A")).toEqual(["A"]);
    expect(bfs(g, "A", "E")).toBeNull(); // only via the unsure A–D link
    expect(bfs(buildGraph(stints, "certain"), "B", "E")).toEqual(["B", "D", "E"]);
  });
});
