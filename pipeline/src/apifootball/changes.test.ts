import { describe, expect, it } from "vitest";
import type { Build } from "./changes";
import { changesMarkdown, diffBuilds } from "./changes";

const prev: Build = {
  players: [
    ["Q1", "Messi", 200],
    ["Q2", "Neymar", 150],
    ["Q3", "Old Player", 20],
  ],
  links: [
    ["Q1", "Q2", "Barcelona", 2013],
    ["Q2", "Q3", "PSG", 2017],
  ],
};
const next: Build = {
  players: [
    ["Q1", "Messi", 200],
    ["Q2", "Neymar", 150],
    ["Q4", "New Kid", 10],
    ["Q5", "New Star", 90],
  ],
  links: [
    ["Q2", "Q1", "Barcelona", 2013],
    ["Q4", "Q1", "Inter Miami", 2026],
    ["Q5", "Q2", "Santos", 2026],
  ],
};

describe("diffBuilds", () => {
  it("lists added and removed players and counts link changes", () => {
    const c = diffBuilds(prev, next);
    expect(c.added.map((p) => p.name)).toEqual(["New Star", "New Kid"]);
    expect(c.added[0]!.clubs).toEqual(["Santos"]);
    expect(c.removed).toEqual([{ qid: "Q3", name: "Old Player" }]);
    expect(c.linksAdded).toBe(2);
    expect(c.linksRemoved).toBe(1);
  });
  it("treats a first build as everyone added", () => {
    const c = diffBuilds(null, next);
    expect(c.added).toHaveLength(4);
    expect(c.removed).toEqual([]);
    expect(c.linksAdded).toBe(3);
  });
});

describe("changesMarkdown", () => {
  it("writes counts and names", () => {
    const md = changesMarkdown(diffBuilds(prev, next), "2026-12-21");
    expect(md).toContain("Players added: 2; removed: 1");
    expect(md).toContain("- New Star (Q5, 90 languages): Santos");
    expect(md).toContain("- Old Player (Q3)");
  });
  it("says None when nothing changed", () => {
    const md = changesMarkdown(diffBuilds(next, next), "2026-12-21");
    expect(md).toContain("None.");
    expect(md).toContain("Links added: 0; removed: 0");
  });
});
