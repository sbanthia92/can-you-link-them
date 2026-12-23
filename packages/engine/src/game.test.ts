import { describe, expect, it } from "vitest";
import { pack, puzzle } from "./fixture.test-util";
import {
  applyMove,
  getHint,
  giveUp,
  newGame,
  score,
  shareText,
  undo,
  type Game,
  type Move,
} from "./game";

const play = (moves: Move[], game: Game = newGame(puzzle)) =>
  moves.reduce((g, m) => applyMove(pack, g, m), game);
const fill = (...ps: string[]): Move[] =>
  ps.map((player, slot) => ({ type: "set" as const, slot, player }));
const submit: Move = { type: "submit" };

describe("newGame", () => {
  it("starts with 3 empty slots", () => {
    const g = newGame(puzzle);
    expect(g.slots).toEqual([null, null, null]);
    expect(g.status).toBe("playing");
  });
});

describe("applyMove", () => {
  it("wins with a good chain", () => {
    const g = play([...fill("A1", "M1", "C1"), submit]);
    expect(g.status).toBe("won");
    expect(g.submissions[0]!.links.map((l) => l.link?.club)).toEqual([
      "Chelsea",
      "Juventus",
      "Inter",
      "Arsenal",
    ]);
  });
  it("marks the bad link and uses the lifeline on a wrong submit", () => {
    const g = play([...fill("A1", "M2", "C2"), submit]);
    expect(g.status).toBe("playing");
    expect(g.lifelineUsed).toBe(true);
    expect(g.submissions[0]!.links.map((l) => l.link !== null)).toEqual([true, false, true, true]);
  });
  it("can win on the second try", () => {
    const g = play([
      ...fill("A1", "M2", "C2"),
      submit,
      { type: "set", slot: 0, player: "A2" },
      submit,
    ]);
    expect(g.status).toBe("won");
  });
  it("loses on a second wrong submit and reveals an answer", () => {
    const g = play([...fill("A1", "M2", "C2"), submit, submit]);
    expect(g.status).toBe("lost");
    expect(g.reveal).toEqual(["S", "X", "C2", "E"]); // a shortest answer
  });
  it("refuses submit with fewer than 2 players", () => {
    const g = play([{ type: "set", slot: 0, player: "A1" }, submit]);
    expect(g.error).toBe("not-filled");
    expect(g.submissions).toHaveLength(0);
  });
  it("skips an empty slot: 2 players are enough", () => {
    const g = play([
      { type: "set", slot: 0, player: "X" },
      { type: "set", slot: 2, player: "C2" },
      submit,
    ]);
    expect(g.status).toBe("won");
    expect(g.submissions[0]!.chain).toEqual(["S", "X", "C2", "E"]);
    expect(g.submissions[0]!.links).toHaveLength(3);
    expect(g.fewest).toBe(2);
  });
  it("refuses a player used twice, or the start or end", () => {
    const base = play([{ type: "set", slot: 0, player: "A1" }]);
    expect(applyMove(pack, base, { type: "set", slot: 1, player: "A1" }).error).toBe(
      "already-used",
    );
    expect(applyMove(pack, base, { type: "set", slot: 1, player: "S" }).error).toBe("already-used");
    expect(applyMove(pack, base, { type: "set", slot: 1, player: "E" }).error).toBe("already-used");
    // replacing a slot with the same player is fine
    expect(applyMove(pack, base, { type: "set", slot: 0, player: "A1" }).error).toBeNull();
  });
  it("refuses bad slots and unknown players", () => {
    const g = newGame(puzzle);
    expect(applyMove(pack, g, { type: "set", slot: 3, player: "A1" }).error).toBe("bad-slot");
    expect(applyMove(pack, g, { type: "clear", slot: -1 }).error).toBe("bad-slot");
    expect(applyMove(pack, g, { type: "set", slot: 0, player: "zz" }).error).toBe("unknown-player");
  });
  it("clears a slot", () => {
    const g = play([
      { type: "set", slot: 1, player: "M1" },
      { type: "clear", slot: 1 },
    ]);
    expect(g.slots).toEqual([null, null, null]);
    expect(g.history).toEqual([]);
  });
  it("refuses moves after the game ends", () => {
    const g = play([...fill("A1", "M1", "C1"), submit]);
    expect(applyMove(pack, g, { type: "clear", slot: 0 }).error).toBe("game-over");
  });
  it("does not change the old game", () => {
    const g = newGame(puzzle);
    applyMove(pack, g, { type: "set", slot: 0, player: "A1" });
    expect(g.slots).toEqual([null, null, null]);
  });
});

describe("undo", () => {
  it("empties the slot filled last", () => {
    const g = undo(
      play([
        { type: "set", slot: 2, player: "C1" },
        { type: "set", slot: 0, player: "A1" },
      ]),
    );
    expect(g.slots).toEqual([null, null, "C1"]);
    expect(undo(g).slots).toEqual([null, null, null]);
    expect(undo(undo(g)).slots).toEqual([null, null, null]);
  });
  it("refuses after the game ends", () => {
    expect(undo(giveUp(pack, newGame(puzzle))).error).toBe("game-over");
  });
});

describe("giveUp", () => {
  it("loses and reveals an answer", () => {
    const g = giveUp(pack, newGame(puzzle));
    expect(g.status).toBe("lost");
    expect(g.gaveUp).toBe(true);
    expect(g.reveal).toEqual(["S", "X", "C2", "E"]); // a shortest answer
  });
});

describe("getHint", () => {
  it("describes the first player of a shortest answer, no names", () => {
    const g = getHint(pack, newGame(puzzle));
    expect(g.hint).toEqual({
      slot: 0,
      with: "S",
      link: { club: "Milan", season: 2010 },
      keep: [null, null, null],
      drop: [],
      skip: null,
    });
  });
  it("builds on the picks made so far", () => {
    const g = getHint(pack, play(fill("A1")));
    expect(g.hint).toMatchObject({ slot: 1, with: "A1", link: { club: "Juventus" } });
  });
  it("isn't used up when the picks already link the two", () => {
    const g = getHint(pack, play(fill("X", "C2")));
    expect(g.hint).toBeNull();
    expect(g.error).toBe("already-linked");
    expect(score(play([submit], g)).stars).toBe(3);
  });
  it("is only one hint: asking again changes nothing", () => {
    const g = getHint(pack, newGame(puzzle));
    const again = getHint(pack, applyMove(pack, g, { type: "set", slot: 0, player: "A2" }));
    expect(again.hint).toEqual(g.hint);
  });
  it("refuses after the game ends", () => {
    expect(getHint(pack, giveUp(pack, newGame(puzzle))).error).toBe("game-over");
  });
});

describe("score", () => {
  it("3 stars for a first-try win", () => {
    expect(score(play([...fill("A1", "M1", "C1"), submit]))).toEqual({
      result: "won",
      stars: 3,
      tries: 1,
      hintUsed: false,
      lifelineUsed: false,
      shortest: false,
    });
  });
  it("marks a win with the fewest players as shortest", () => {
    const g = play([...fill("X", "C2"), submit]);
    expect(g.status).toBe("won");
    expect(score(g).shortest).toBe(true);
    expect(shareText(g)).toBe("Five-a-Side Link · Dec 14\n⭐⭐⭐ 🎯");
  });
  it("loses a star for the hint and one for the lifeline", () => {
    const g = getHint(pack, play([...fill("A1", "M2", "C2"), submit]));
    expect(score(play([{ type: "set", slot: 0, player: "A2" }, submit], g)).stars).toBe(1);
  });
  it("0 stars when lost or still playing", () => {
    expect(score(giveUp(pack, newGame(puzzle))).stars).toBe(0);
    expect(score(newGame(puzzle)).result).toBe("playing");
  });
});

describe("shareText", () => {
  it("shows the stars and what they cost, with no names or links", () => {
    const g = play([
      ...fill("A1", "M2", "C2"),
      submit,
      { type: "set", slot: 0, player: "A2" },
      submit,
    ]);
    expect(g.status).toBe("won");
    expect(shareText(g, "https://x.test/7")).toBe(
      "Five-a-Side Link · Dec 14\n⭐⭐ · 🟨\nhttps://x.test/7",
    );
    expect(shareText(getHint(pack, g))).toBe("Five-a-Side Link · Dec 14\n⭐⭐ · 🟨");
    const both = play(
      [{ type: "set", slot: 0, player: "A2" }, submit],
      getHint(pack, play([...fill("A1", "M2", "C2"), submit])),
    );
    expect(shareText(both)).toBe("Five-a-Side Link · Dec 14\n⭐ · 💡 🟨");
  });
  it("a red card for a loss, a white flag for giving up", () => {
    const lost = play([
      ...fill("A1", "M2", "C2"),
      submit,
      { type: "set", slot: 1, player: "X" },
      submit,
    ]);
    expect(lost.status).toBe("lost");
    expect(shareText(lost)).toBe("Five-a-Side Link · Dec 14\n🟨🟥");
    expect(shareText(giveUp(pack, newGame(puzzle)))).toBe("Five-a-Side Link · Dec 14\n🏳️");
  });
});
