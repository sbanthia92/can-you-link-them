import { describe, expect, it } from "vitest";
import { file, pack } from "./fixture.test-util";
import { getPlayer, loadPack, normalize, seasonLabel, seasonsLabel } from "./pack";

describe("loadPack", () => {
  it("indexes players most famous first", () => {
    expect(pack.players.map((p) => p.id).slice(0, 3)).toEqual(["S", "E", "A1"]);
    expect(pack.index.get("E")).toBe(1);
  });
  it("sorts by fame even if the file is not", () => {
    const p = loadPack({ ...file, players: [...file.players].reverse() });
    expect(p.players[0]!.id).toBe("S");
  });
  it("stores each link both ways, once", () => {
    const dup = loadPack({ ...file, links: [...file.links, ["A1", "S", "Chelsea", 2010]] });
    expect(dup.nbrs.length).toBe(file.links.length * 2);
  });
  it("throws on a link to an unknown player", () => {
    expect(() => loadPack({ ...file, links: [["S", "nobody", "x", 2010]] })).toThrow();
  });
  it("throws on a duplicate player", () => {
    expect(() => loadPack({ ...file, players: [...file.players, ["S", "Again", 1]] })).toThrow();
  });
});

describe("season span", () => {
  it("comes from shared seasons in a pair-list pack", () => {
    const s = pack.index.get("S")!;
    expect([pack.firstSeason[s], pack.lastSeason[s]]).toEqual([2010, 2011]);
    expect(pack.firstSeason[pack.index.get("L")!]).toBe(0);
  });
});

describe("getPlayer", () => {
  it("finds a player by id", () => expect(getPlayer(pack, "X")?.name).toBe("Xavi Short"));
  it("returns null for an unknown id", () => expect(getPlayer(pack, "nope")).toBeNull());
});

describe("normalize", () => {
  it("drops accents, case and punctuation", () => {
    expect(normalize("Martin Ødegaard")).toBe("martin odegaard");
    expect(normalize("Müller-Wohlfahrt")).toBe("muller wohlfahrt");
    expect(normalize("Łukasz Piszczek")).toBe("lukasz piszczek");
    expect(normalize("N'Golo Kanté")).toBe("n golo kante");
  });
});

describe("seasonLabel", () => {
  it("formats a season", () => {
    expect(seasonLabel(2015)).toBe("2015-16");
    expect(seasonLabel(2099)).toBe("2099-00");
  });
});

describe("seasonsLabel", () => {
  it("says seasons in a few words", () => {
    expect(seasonsLabel([])).toBe("");
    expect(seasonsLabel([2010])).toBe("2010-11");
    expect(seasonsLabel([2013, 2010, 2011, 2012])).toBe("2010-11 to 2013-14");
    expect(seasonsLabel([2010, 2012])).toBe("2010-11, 2012-13");
    expect(seasonsLabel([2010, 2011, 2016])).toBe("2010-11 to 2011-12, 2016-17");
    expect(seasonsLabel([2010, 2012, 2013, 2017])).toBe("2010-11, 2012-13 to 2013-14, 2017-18");
    expect(seasonsLabel([2010, 2010])).toBe("2010-11");
  });
});
