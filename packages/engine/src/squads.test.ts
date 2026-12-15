import { describe, expect, it } from "vitest";
import { file, pack } from "./fixture.test-util";
import { checkLink } from "./graph";
import { loadPack, type SquadPackFile } from "./pack";
import { buildSquadPack, isNewerPack, packManifest, samePackData, type Squad } from "./squads";

const meta = { built: "2026-12-14", rule: "test", source: "test", version: 3 };
const players = file.players.map(([id, name, fame]) => ({ id, name, fame }));
// every fixture link as a two-player squad
const pairSquads: Squad[] = file.links.map(([a, b, club, season]) => ({
  club,
  season,
  players: [a, b],
}));

describe("buildSquadPack", () => {
  const sp = buildSquadPack(meta, [...players].reverse(), [
    { club: "Roma", season: 2012, players: ["E", "S", "X", "nobody"] },
    { club: "Ajax", season: 2011, players: ["L"] },
  ]);
  it("puts players most famous first", () => expect(sp.players[0]![0]).toBe("S"));
  it("stores members as gaps, leaving out unknown players", () => {
    // S=0, E=1, X=8
    expect(sp.squads).toEqual([[0, 2012, [0, 1, 7]]]);
  });
  it("drops squads under 2 players and their clubs", () => expect(sp.clubs).toEqual(["Roma"]));
});

describe("loadPack from squads", () => {
  const sp = loadPack(buildSquadPack(meta, players, pairSquads));
  it("gives the same links as the pair list", () => {
    expect([...sp.nbrs]).toEqual([...pack.nbrs]);
    expect([...sp.offsets]).toEqual([...pack.offsets]);
    for (const [a, b, club, season] of file.links)
      expect(checkLink(sp, a, b)).toEqual({ club, season, seasons: [season] });
  });
  it("links everyone in a squad and keeps the first shared season", () => {
    const p = loadPack(
      buildSquadPack(meta, players, [
        { club: "Roma", season: 2015, players: ["S", "E", "X"] },
        { club: "Lazio", season: 2012, players: ["S", "E"] },
      ]),
    );
    expect(checkLink(p, "S", "E")).toEqual({ club: "Lazio", season: 2012, seasons: [2012] });
    expect(checkLink(p, "E", "X")).toEqual({ club: "Roma", season: 2015, seasons: [2015] });
    expect(checkLink(p, "S", "L")).toBeNull();
    const s = p.index.get("S")!;
    expect([p.firstSeason[s], p.lastSeason[s]]).toEqual([2012, 2015]);
  });
  it("lists every season shared, at the club where they shared the most", () => {
    const p = loadPack(
      buildSquadPack(meta, players, [
        { club: "Roma", season: 2012, players: ["S", "E"] },
        { club: "Lazio", season: 2014, players: ["S", "E"] },
        { club: "Lazio", season: 2015, players: ["S", "E"] },
        { club: "Lazio", season: 2017, players: ["S", "E"] },
      ]),
    );
    expect(checkLink(p, "S", "E")).toEqual({
      club: "Lazio",
      season: 2014,
      seasons: [2014, 2015, 2017],
    });
  });
  it("rejects bad files", () => {
    const good = buildSquadPack(meta, players, pairSquads);
    const bad = (f: Partial<SquadPackFile>) => () => loadPack({ ...good, ...f });
    expect(bad({ squads: [[0, 2010, [0, 99]]] })).toThrow();
    expect(bad({ squads: [[99, 2010, [0, 1]]] })).toThrow();
    expect(bad({ players: [...good.players].reverse() })).toThrow();
    expect(bad({ players: [...good.players, ["S", "again", 0]] })).toThrow();
  });
});

describe("packManifest", () => {
  it("describes the pack file", () => {
    expect(packManifest(buildSquadPack(meta, players, pairSquads))).toEqual({
      version: 3,
      file: "pack-3.json",
      built: "2026-12-14",
      players: 10,
      squads: 10,
    });
  });
});

describe("isNewerPack", () => {
  const m = packManifest(buildSquadPack(meta, players, pairSquads));
  it("is true with no pack or an older one", () => {
    expect(isNewerPack(m, null)).toBe(true);
    expect(isNewerPack(m, 2)).toBe(true);
  });
  it("is false for the same or a newer one", () => {
    expect(isNewerPack(m, 3)).toBe(false);
    expect(isNewerPack(m, 4)).toBe(false);
  });
});

describe("samePackData", () => {
  const a = buildSquadPack(meta, players, pairSquads);
  it("ignores build date and version", () => {
    expect(
      samePackData(a, buildSquadPack({ ...meta, version: 9, built: "x" }, players, pairSquads)),
    ).toBe(true);
  });
  it("sees a change in squads, and no earlier pack", () => {
    expect(samePackData(a, buildSquadPack(meta, players, pairSquads.slice(1)))).toBe(false);
    expect(samePackData(null, a)).toBe(false);
  });
});

describe("player details", () => {
  it("stores nationality and position and loads them back", () => {
    const f = buildSquadPack(
      meta,
      [
        { id: "A", name: "A", fame: 3, nationality: "Norway", position: "Forward" },
        { id: "B", name: "B", fame: 2, nationality: "Spain" },
        { id: "C", name: "C", fame: 1, position: "Defender" },
        { id: "D", name: "D", fame: 0 },
      ],
      [{ club: "X", season: 2020, players: ["A", "B", "C", "D"] }],
    );
    expect(f.players).toEqual([
      ["A", "A", 3, "Norway", "Forward"],
      ["B", "B", 2, "Spain"],
      ["C", "C", 1, null, "Defender"],
      ["D", "D", 0],
    ]);
    const p = loadPack(f);
    expect(p.players.map((x) => [x.nationality, x.position])).toEqual([
      ["Norway", "Forward"],
      ["Spain", undefined],
      [undefined, "Defender"],
      [undefined, undefined],
    ]);
  });
});
