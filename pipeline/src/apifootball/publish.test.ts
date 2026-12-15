import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack, checkLink } from "@cylt/engine";
import { publishPack, squadsFrom } from "./publish";

const players = [
  { id: "A", name: "Al", fame: 30 },
  { id: "B", name: "Bo", fame: 20 },
  { id: "C", name: "Cy", fame: 10 },
];

describe("squadsFrom", () => {
  it("groups players by club season", () => {
    const seasons = new Map([
      ["A", new Set(["1|2015", "2|2016"])],
      ["B", new Set(["1|2015"])],
    ]);
    const names = new Map([[1, "Roma"]]);
    expect(squadsFrom(seasons, names)).toEqual([
      { club: "Roma", season: 2015, players: ["A", "B"] },
      { club: "Team 2", season: 2016, players: ["A"] },
    ]);
  });
});

describe("publishPack", () => {
  const squads = [{ club: "Roma", season: 2015, players: ["A", "B"] }];
  it("writes a numbered pack and latest.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "pack-"));
    const r = publishPack(dir, "2026-12-14", players, squads);
    expect(r).toMatchObject({ changed: true, manifest: { version: 1, file: "pack-1.json" } });
    const latest = JSON.parse(readFileSync(join(dir, "latest.json"), "utf8"));
    expect(latest.file).toBe("pack-1.json");
    const pack = loadPack(JSON.parse(readFileSync(join(dir, "pack-1.json"), "utf8")));
    expect(checkLink(pack, "A", "B")).toMatchObject({ club: "Roma", season: 2015 });
  });
  it("keeps the version when the data is the same", () => {
    const dir = mkdtempSync(join(tmpdir(), "pack-"));
    publishPack(dir, "2026-12-14", players, squads);
    const r = publishPack(dir, "2026-12-21", players, squads);
    expect(r).toMatchObject({ changed: false, manifest: { version: 1, built: "2026-12-14" } });
  });
  it("bumps the version on new data and keeps only the newest two packs", () => {
    const dir = mkdtempSync(join(tmpdir(), "pack-"));
    publishPack(dir, "d1", players, squads);
    publishPack(dir, "d2", players, [
      ...squads,
      { club: "Roma", season: 2016, players: ["B", "C"] },
    ]);
    const r = publishPack(dir, "d3", players, [
      { club: "Ajax", season: 2017, players: ["A", "C"] },
    ]);
    expect(r.manifest.version).toBe(3);
    expect(readdirSync(dir).sort()).toEqual(["latest.json", "pack-2.json", "pack-3.json"]);
  });
});
