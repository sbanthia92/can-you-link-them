import { describe, expect, it } from "vitest";
import { applyMove, getHint, giveUp, newGame, type Game, type Move } from "@cylt/engine";
import { pack, puzzle } from "./fixture.test-util";
import {
  clubsWorn,
  detailLine,
  hintView,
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
      { state: "good", text: "Dortmund · 2019-20", at: { club: "Dortmund", season: 2019 } },
      { state: "bad", text: "Never teammates" },
      { state: "good", text: "Roma · 2018-19", at: { club: "Roma", season: 2018 } },
      { state: "good", text: "Roma · 2020-21", at: { club: "Roma", season: 2020 } },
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
    expect(linkViews(pack, g)[2]).toEqual({
      state: "answer",
      text: "Barcelona · 2022-23",
      at: { club: "Barcelona", season: 2022 },
    });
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

describe("hintView", () => {
  const hinted = (...ps: (string | null)[]) =>
    getHint(
      pack,
      play(ps.flatMap((player, slot) => (player ? [{ type: "set" as const, slot, player }] : []))),
    );

  it("describes the first player of an answer without naming them", () => {
    const view = hintView(pack, hinted())!;
    expect(view).toEqual({
      title: "Player 1 could be",
      text: "A midfielder who played with Start Striker at Dortmund, 2019-20.",
      notes: [],
      next: 0,
    });
    expect(JSON.stringify(view)).not.toContain("Alpha Ace");
  });

  it("says nothing before the hint is used", () => {
    expect(hintView(pack, newGame(puzzle))).toBeNull();
  });

  it("says an attacker for a forward", () => {
    const back = { ...puzzle, start: "E", end: "S" };
    expect(hintView(pack, getHint(pack, newGame(back)))!.text).toBe(
      "An attacker who played with End Forward at Barcelona, 2017-18.",
    );
  });

  it("builds on a pick, and says player when the position isn't known", () => {
    expect(hintView(pack, hinted("A2"))).toEqual({
      title: "Player 2 could be",
      text: "A player who played with Alpha Two at Lyon, 2016-17.",
      notes: [],
      next: 1,
    });
  });

  it("says where to move a pick, until it is moved", () => {
    const g = hinted("M");
    expect(hintView(pack, g)).toMatchObject({
      title: "Player 1 could be",
      notes: ["Move Mid Man to Player 2."],
    });
    const moved = play(
      [
        { type: "clear", slot: 0 },
        { type: "set", slot: 1, player: "M" },
      ],
      g,
    );
    expect(hintView(pack, moved)!.notes).toEqual([]);
  });

  it("points at the place to fill, until it is filled or the picks change", () => {
    const g = hinted("A", "M");
    expect(hintView(pack, g)!.next).toBe(2);
    expect(hintView(pack, play([{ type: "set", slot: 2, player: "C" }], g))!.next).toBeNull();
    expect(hintView(pack, play([{ type: "clear", slot: 0 }], g))!.next).toBeNull();
  });

  it("says which pick to take out, until it is gone", () => {
    const g = hinted("A", "M2");
    expect(hintView(pack, g)!.notes).toEqual(["Take out Mid Two. You don't need that pick."]);
    expect(hintView(pack, play([{ type: "clear", slot: 1 }], g))!.notes).toEqual([]);
  });

  it("says when a pick can't be used at all", () => {
    expect(hintView(pack, hinted("L"))).toMatchObject({
      title: "Player 1 could be",
      notes: ["Take out Lone Wolf. You don't need that pick."],
    });
  });

  it("says when the picks it was built on have changed", () => {
    const g = play([{ type: "set", slot: 0, player: "A2" }], hinted("A"));
    const view = hintView(pack, g)!;
    expect(view.text).toContain("played with Alpha Ace");
    expect(view.notes).toEqual(["You've changed your picks since this hint."]);
  });

  it("still reads a hint saved by an older version", () => {
    const old = {
      withFirst: { club: "Dortmund", season: 2019 },
      withLast: { club: "Barcelona", season: 2017 },
    };
    const g = { ...newGame(puzzle), hint: old } as unknown as Game;
    expect(hintView(pack, g)).toEqual(hintView(pack, hinted()));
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
  it("dresses players in the clubs of their proven links only", () => {
    const at = (club: string, season = 2015) => ({
      state: "good",
      text: club,
      at: { club, season },
    });
    const links = [
      at("Roma"),
      at("Roma", 2017),
      at("Lyon"),
      { state: "bad", text: "x" },
    ] as LinkView[];
    const clubs = (k: number) => clubsWorn(links, k).map((x) => x.club);
    expect([0, 1, 2, 3, 4].map(clubs)).toEqual([
      ["Roma"],
      ["Roma"],
      ["Roma", "Lyon"],
      ["Lyon"],
      [],
    ]);
    // one club, two links: the first link's season gives the number
    expect(clubsWorn(links, 1)).toEqual([{ club: "Roma", season: 2015 }]);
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
      top: "calc(12.5% + 15px)",
    });
    expect(passSpot(one, two, "Rayan Aït-Nouri")).toEqual({
      left: "54%",
      top: "calc(37.5% + 15px)",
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
    expect(passHeight([one, link("")], ["Elliot Anderson", "B"])).toBe(129);
    expect(passHeight([one, one], ["A", "Pierre-Emerick Aubameyang"])).toBe(147);
    expect(passHeight([one, two], ["A", "B"])).toBe(144);
    expect(passHeight([link("Never teammates")], ["A"])).toBe(129);
  });
  it("moves the club down under a name that takes two lines", () => {
    const [start, one] = pitchSpots(5) as [Spot, Spot];
    expect(wraps("Rayan Aït-Nouri")).toBe(false);
    expect(wraps("Pierre-Emerick Aubameyang")).toBe(true);
    expect(passSpot(start, one, "Pierre-Emerick Aubameyang")).toEqual({
      left: "37%",
      top: "calc(12.5% + 24px)",
    });
  });
});
