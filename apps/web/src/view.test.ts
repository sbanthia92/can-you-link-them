import { describe, expect, it } from "vitest";
import { applyMove, getHint, giveUp, newGame, type Move } from "@cylt/engine";
import { pack, puzzle } from "./fixture.test-util";
import {
  detailLine,
  hintText,
  initials,
  linkViews,
  passHeight,
  passSpot,
  pitchSpots,
  seasonLines,
  shownChain,
  starsShown,
  wraps,
  type LinkView,
  type Spot,
} from "./view";

const play = (moves: Move[], g = newGame(puzzle)) =>
  moves.reduce((x, m) => applyMove(pack, x, m), g);
const fill = (a: string, b: string, c: string): Move[] => [
  { type: "set", slot: 0, player: a },
  { type: "set", slot: 1, player: b },
  { type: "set", slot: 2, player: c },
];

describe("linkViews", () => {
  it("is blank before a submit", () => {
    expect(linkViews(pack, newGame(puzzle)).map((l) => l.state)).toEqual([
      "none",
      "none",
      "none",
      "none",
    ]);
  });
  it("shows each link's club and season, or a broken link, after a submit", () => {
    const g = play([...fill("A", "M2", "C2"), { type: "submit" }]);
    expect(linkViews(pack, g)).toEqual([
      { state: "good", text: "Dortmund · 2019-20" },
      { state: "bad", text: "Never teammates" },
      { state: "good", text: "Roma · 2018-19" },
      { state: "good", text: "Roma · 2020-21" },
    ]);
  });
  it("blanks links whose players changed since the submit", () => {
    const g = play([
      ...fill("A", "M2", "C2"),
      { type: "submit" },
      { type: "set", slot: 1, player: "M" },
    ]);
    expect(linkViews(pack, g).map((l) => l.state)).toEqual(["good", "none", "none", "good"]);
  });
  it("shows the answer's links after a loss", () => {
    const g = giveUp(pack, newGame(puzzle));
    expect(shownChain(g).map((x) => x.id)).toEqual(["S", "A", "M", "C", "E"]);
    expect(linkViews(pack, g)[2]).toEqual({ state: "answer", text: "Barcelona · 2022-23" });
  });
});

describe("2 players", () => {
  it("skips an empty slot on the links, and a win shows only the players used", () => {
    const g = play([
      { type: "set", slot: 0, player: "A" },
      { type: "set", slot: 1, player: "M" },
      { type: "submit" },
    ]);
    // S-A-M-E is not a chain in this pack: M and E were never teammates.
    // With the 3rd slot hidden, the broken line runs from M to E...
    expect(linkViews(pack, g, false).map((l) => l.state)).toEqual(["good", "good", "bad"]);
    // ...and once an empty 3rd slot is opened between them, it goes away.
    expect(linkViews(pack, g).map((l) => l.state)).toEqual(["good", "good", "none", "none"]);
  });
});

describe("hintText", () => {
  it("describes the first player of an answer without naming them", () => {
    const text = hintText(pack, getHint(pack, newGame(puzzle)));
    expect(text).toBe("A midfielder who played with Start Striker at Dortmund, 2019-20.");
    expect(text).not.toContain("Alpha Ace");
  });

  it("says nothing before the hint is used", () => {
    expect(hintText(pack, newGame(puzzle))).toBe("");
  });

  it("says an attacker for a forward", () => {
    const back = { ...puzzle, start: "E", end: "S" };
    expect(hintText(pack, getHint(pack, newGame(back)))).toBe(
      "An attacker who played with End Forward at Barcelona, 2017-18.",
    );
  });

  it("says player when the position isn't known", () => {
    const players = pack.players.map((p) => ({ ...p, position: undefined }));
    const noPositions = { ...pack, players } as unknown as typeof pack;
    expect(hintText(noPositions, getHint(pack, newGame(puzzle)))).toBe(
      "A player who played with Start Striker at Dortmund, 2019-20.",
    );
  });
});

describe("starsShown", () => {
  it("counts the stars still in play: the hint and a yellow card each take one", () => {
    expect(starsShown(newGame(puzzle))).toEqual({ count: 3, won: false });
    const hinted = getHint(pack, newGame(puzzle));
    expect(starsShown(hinted)).toEqual({ count: 2, won: false });
    const booked = play([...fill("A", "M2", "C2"), { type: "submit" }], hinted);
    expect(starsShown(booked)).toEqual({ count: 1, won: false });
  });
  it("shows the stars won, or none after a loss", () => {
    const won = play([...fill("A", "M", "C"), { type: "submit" }]);
    expect(won.status).toBe("won");
    expect(starsShown(won)).toEqual({ count: 3, won: true });
    expect(starsShown(giveUp(pack, newGame(puzzle)))).toEqual({ count: 0, won: false });
  });
});

describe("detailLine", () => {
  it("joins what is known", () => {
    expect(detailLine({ position: "Forward", nationality: "Norway" })).toBe("Attacker · Norway");
    expect(detailLine({ position: "Defender" })).toBe("Defender");
    expect(detailLine({ nationality: "Spain" })).toBe("Spain");
    expect(detailLine({})).toBe("");
  });
});

describe("pitch", () => {
  it("shortens a name to its initials", () => {
    expect(initials("Cody Gakpo")).toBe("CG");
    expect(initials("Charles De Ketelaere")).toBe("CK");
    expect(initials("Alisson")).toBe("AL");
    expect(initials("Éder Militão")).toBe("ÉM");
  });
  it("spreads the players evenly, zigzagging between start and end", () => {
    expect(pitchSpots(4).map((p) => p.x)).toEqual([50, 30, 70, 50]);
    expect(pitchSpots(5).map((p) => p.x)).toEqual([50, 30, 70, 30, 50]);
    expect(pitchSpots(5).map((p) => p.y)).toEqual([0, 25, 50, 75, 100]);
  });
  it("puts each club on its line, between the two players", () => {
    const [start, one, two] = pitchSpots(5) as [Spot, Spot, Spot];
    expect(passSpot(start, one, "Elliot Anderson")).toEqual({
      left: "38%",
      top: "calc(12.5% + 12px)",
    });
    expect(passSpot(one, two, "Rayan Aït-Nouri")).toEqual({
      left: "54%",
      top: "calc(37.5% + 12px)",
    });
  });
  it("breaks long season lists into lines at the commas", () => {
    expect(seasonLines("2010-11 to 2016-17")).toEqual(["2010-11 to 2016-17"]);
    expect(seasonLines("2010-11, 2012-13 to 2014-15")).toEqual(["2010-11, 2012-13 to 2014-15"]);
    expect(seasonLines("2010-11 to 2011-12, 2014-15 to 2015-16, 2017-18")).toEqual([
      "2010-11 to 2011-12",
      "2014-15 to 2015-16, 2017-18",
    ]);
  });
  it("makes room for clubs, long names and season lists", () => {
    const link = (text: string): LinkView => ({ state: text ? "good" : "none", text });
    const one = link("Roma · 2018-19");
    const two = link("Roma · 2010-11 to 2011-12, 2014-15 to 2015-16");
    expect(passHeight([link(""), link("")], ["A", null])).toBe(0);
    expect(passHeight([one, link("")], ["Elliot Anderson", "B"])).toBe(121);
    expect(passHeight([one, one], ["A", "Pierre-Emerick Aubameyang"])).toBe(139);
    expect(passHeight([one, two], ["A", "B"])).toBe(136);
    expect(passHeight([link("Never teammates")], ["A"])).toBe(121);
  });
  it("moves the club down under a name that takes two lines", () => {
    const [start, one] = pitchSpots(5) as [Spot, Spot];
    expect(wraps("Rayan Aït-Nouri")).toBe(false);
    expect(wraps("Pierre-Emerick Aubameyang")).toBe(true);
    expect(passSpot(start, one, "Pierre-Emerick Aubameyang")).toEqual({
      left: "37%",
      top: "calc(12.5% + 21px)",
    });
  });
});
